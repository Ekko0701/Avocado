import type { QaJob, QaWatchApp, QaWatchSettings } from "@qa/shared";
import { describe, expect, it } from "vitest";
import { QaWatchPoller, isHandled, retryPrompt, wakePrompt } from "./qa-watch-poller";

const app: QaWatchApp = { id: "a1", project: "앱-QA", tag: "자동수정", scope: "assigned_to_me", repoPath: "/repo", enabled: true };
const settings: QaWatchSettings = { enabled: true, intervalMinutes: 1, days: [1], startHour: 9, endHour: 18, autoMr: true, autoComment: false, apps: [app, { ...app, id: "a2", enabled: false }] };

function setup(over: { claim?: () => { reason: string } | { settings: QaWatchSettings }; tickets?: string[]; handled?: string[]; wake?: () => Promise<void> } = {}) {
  const woken: string[] = [];
  const log: string[] = [];
  let asked = 0;
  const poller = new QaWatchPoller({
    watch: { claim: over.claim ?? (() => ({ settings })) },
    jobs: { list: () => (over.handled ?? []).map((ticket) => ({ ticket }) as QaJob) },
    dooray: {
      openTickets: () => {
        asked += 1;
        return Promise.resolve((over.tickets ?? []).map((ticket) => ({ ticket, postId: `id-${ticket}` })));
      },
    },
    wake: (prompt) => {
      woken.push(prompt);
      return over.wake?.() ?? Promise.resolve();
    },
    log: (line) => log.push(line),
  });
  return { poller, woken, log, asked: () => asked };
}

describe("QaWatchPoller", () => {
  it("확인할 때가 아니면 조회하지 않는다", async () => {
    const t = setup({ claim: () => ({ reason: "자동 처리가 꺼져 있다." }), tickets: ["앱-QA/1"] });
    await t.poller.tick();
    expect(t.asked()).toBe(0);
    expect(t.woken).toEqual([]);
  });

  it("새 티켓이 없으면 켜진 항목만 조회하고 Claude Code 를 깨우지 않는다", async () => {
    const t = setup({ tickets: ["앱-QA/1"], handled: ["앱-QA/1"] });
    await t.poller.tick();
    expect(t.asked()).toBe(1);
    expect(t.woken).toEqual([]);
  });

  it("아직 다루지 않은 티켓 중 먼저 등록된 한 건으로 깨우고, 같은 티켓으로 다시 깨우지 않는다", async () => {
    const t = setup({ tickets: ["앱-QA/1", "앱-QA/2", "앱-QA/3"], handled: ["앱-QA/1"] });
    await t.poller.tick();
    expect(t.woken).toHaveLength(1);
    expect(t.woken[0]).toContain("티켓: 앱-QA/2 (업무 ID id-앱-QA/2)");
    await t.poller.tick();
    expect(t.woken).toHaveLength(2);
    expect(t.woken[1]).toContain("티켓: 앱-QA/3");
    await t.poller.tick();
    expect(t.woken).toHaveLength(2);
  });

  it("깨운 실행이 끝나기 전에는 다시 확인하지 않는다", async () => {
    let finish = () => {};
    const t = setup({ tickets: ["앱-QA/1", "앱-QA/2"], wake: () => new Promise<void>((resolve) => (finish = resolve)) });
    const first = t.poller.tick();
    await Promise.resolve();
    await Promise.resolve();
    await t.poller.tick();
    expect(t.asked()).toBe(1);
    finish();
    await first;
  });

  it("조회가 실패하면 적어 두고 다음 확인을 막지 않는다", async () => {
    const t = setup();
    (t.poller as unknown as { options: { dooray: { openTickets: () => Promise<never> } } }).options.dooray.openTickets = () => Promise.reject(new Error("두레이 토큰을 먼저 저장한다"));
    await t.poller.tick();
    expect(t.log).toEqual(["확인에 실패했다: 두레이 토큰을 먼저 저장한다"]);
    await t.poller.tick();
    expect(t.log).toHaveLength(2);
  });
});

describe("다시 시도", () => {
  const stopped = { id: "j1", ticket: "앱-QA/7", status: "stopped", url: "https://tracker.example.com/project/tasks/4470001", branch: "qa/fix/7", events: [{ at: "", stage: "analysis", message: "기대값이 자료마다 다르다" }] } as unknown as QaJob;
  const withJobs = (jobs: QaJob[], claim?: () => { reason: string } | { settings: QaWatchSettings }, open: { ticket: string; postId: string }[] = []) => {
    const woken: string[] = [];
    const poller = new QaWatchPoller({ watch: { claim: claim ?? (() => ({ settings })) }, jobs: { list: () => jobs }, dooray: { openTickets: () => Promise.resolve(open) }, wake: (prompt) => (woken.push(prompt), Promise.resolve()), log: () => undefined });
    return { poller, woken };
  };

  it("멈춘 작업의 티켓과 업무 ID, 앞선 브랜치와 기록으로 깨운다", async () => {
    const t = withJobs([stopped]);
    await t.poller.retry("j1", " 재생해도 된다 ");
    expect(t.woken).toHaveLength(1);
    expect(t.woken[0]).toContain("적은 답(이 실행에서 따른다): 재생해도 된다");
    expect(t.woken[0]).toContain("다시 시도를 눌렀다");
    expect(t.woken[0]).toContain("티켓: 앱-QA/7 (업무 ID 4470001)");
    expect(t.woken[0]).toContain("앞선 시도의 작업 브랜치: qa/fix/7");
    expect(t.woken[0]).toContain("기대값이 자료마다 다르다");
    expect(retryPrompt(stopped, "1", app, settings)).toContain("저장소 폴더: /repo");
  });

  it("티켓 주소가 없으면 같은 티켓의 다른 작업 주소를, 그래도 없으면 이슈 트래커의 열린 티켓에서 업무 ID 를 찾는다", async () => {
    const noUrl = { ...stopped, url: null } as QaJob;
    const fromSibling = withJobs([noUrl, { ...stopped, id: "j0", status: "succeeded" } as QaJob]);
    await fromSibling.poller.retry("j1");
    expect(fromSibling.woken[0]).toContain("업무 ID 4470001");

    const fromTracker = withJobs([noUrl], undefined, [{ ticket: "앱-QA/7", postId: "999" }]);
    await fromTracker.poller.retry("j1");
    expect(fromTracker.woken[0]).toContain("업무 ID 999");

    await expect(withJobs([noUrl]).poller.retry("j1")).rejects.toThrow("찾지 못했다");
  });

  it("거절한 이유를 로그에 남긴다", async () => {
    const lines: string[] = [];
    const poller = new QaWatchPoller({ watch: { claim: () => ({ reason: "자동 처리가 꺼져 있다." }) }, jobs: { list: () => [stopped] }, dooray: { openTickets: () => Promise.resolve([]) }, wake: () => Promise.resolve(), log: (line) => lines.push(line) });
    await expect(poller.retry("j1")).rejects.toThrow("꺼져 있다");
    expect(lines).toEqual(["다시 시도를 거절했다: 자동 처리가 꺼져 있다."]);
  });

  it("끝난 작업, 설정에 없는 프로젝트, 꺼진 자동 처리, 없는 작업은 이유를 알리고 깨우지 않는다", async () => {
    await expect(withJobs([{ ...stopped, status: "succeeded" } as QaJob]).poller.retry("j1")).rejects.toThrow("멈췄거나 실패한");
    await expect(withJobs([{ ...stopped, ticket: "다른-QA/7" } as QaJob]).poller.retry("j1")).rejects.toThrow("감시 항목이 없다");
    await expect(withJobs([stopped], () => ({ reason: "자동 처리가 꺼져 있다." })).poller.retry("j1")).rejects.toThrow("꺼져 있다");
    await expect(withJobs([]).poller.retry("j1")).rejects.toThrow("찾지 못했다");
  });
});

describe("이미 다룬 티켓", () => {
  it("이슈 트래커의 프로젝트 이름이 바뀌어도 예전 이름의 작업이나 업무 ID 로 같은 티켓을 알아본다", () => {
    const renamed = { ticket: "새이름-QA/22", postId: "4299" };
    const oldJob = { ticket: "앱-QA/22", url: null } as unknown as QaJob;
    const byPostId = { ticket: "다른-QA/1", url: "https://tracker.example.com/project/tasks/4299" } as unknown as QaJob;
    expect(isHandled(renamed, ["앱-QA"], [oldJob])).toBe(true);
    expect(isHandled(renamed, ["새이름-QA"], [byPostId])).toBe(true);
    expect(isHandled(renamed, ["앱-QA"], [{ ticket: "앱-QA/23", url: null } as unknown as QaJob])).toBe(false);
    // 설정에서 프로젝트를 새 이름으로 다시 고른 뒤에는 예전 이름이 previousProjects 로 넘어온다
    expect(isHandled(renamed, ["새이름-QA", "앱-QA"], [oldJob])).toBe(true);
  });
});

describe("취소", () => {
  it("깨워 둔 실행을 끊고, 끊을 실행이 없으면 이유를 알린다", async () => {
    let aborted = false;
    let release: () => void = () => undefined;
    const poller = new QaWatchPoller({
      watch: { claim: () => ({ settings }) },
      jobs: { list: () => [] },
      dooray: { openTickets: () => Promise.resolve([{ ticket: "앱-QA/1", postId: "1" }]) },
      wake: (_p, _a, _s, signal) =>
        new Promise<void>((resolve) => {
          release = resolve;
          signal.addEventListener("abort", () => {
            aborted = true;
            resolve();
          });
        }),
      log: () => undefined,
    });
    expect(() => poller.cancel()).toThrow("없다");
    const ticking = poller.tick();
    await Promise.resolve();
    await Promise.resolve();
    expect(poller.runningTicket()).toBe("앱-QA/1");
    expect(poller.cancel()).toBe("앱-QA/1");
    await ticking;
    expect(aborted).toBe(true);
    expect(poller.runningTicket()).toBeNull();
    release();
  });
});

describe("wakePrompt", () => {
  it("티켓과 저장소 폴더, 사람 확인 없이 해도 되는 일을 적는다", () => {
    const prompt = wakePrompt({ ticket: "앱-QA/7", postId: "123" }, app, settings);
    expect(prompt.startsWith("/qa-fix ")).toBe(true);
    expect(prompt).toContain("저장소 폴더: /repo");
    expect(prompt).toContain("사람 확인 없이 MR 올리기: 해도 된다");
    expect(prompt).toContain("사람 확인 없이 티켓 댓글 달기: 하지 않는다");
  });
});
