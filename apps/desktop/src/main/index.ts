import { app, BrowserWindow, dialog, ipcMain, net, Notification, session, shell } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { AppDatabase } from "./db/database";
import { createHandlers } from "./handlers";
import { registerIpcHandlers } from "./ipc";
import { hardenSession, hardenWebContents, isAllowedAppUrl, secureWebPreferences } from "./security";
import { safeStorageCrypto } from "./settings/safe-storage-crypto";
import { SettingsService, type SecretCrypto } from "./settings/settings-service";
import { createTestOnlyCrypto } from "./settings/test-only-crypto";
import { runCommand } from "./setup/command";
import { ToolInstaller } from "./setup/installer";
import { SetupService } from "./setup/setup-service";
import { loadToolOverrides } from "./setup/tools";
import { AgentDevice } from "./devices/agent-device";
import { DeviceService } from "./devices/device-service";
import { IosDeviceService } from "./devices/ios-device-service";
import { spawnDetached } from "./devices/spawn";
import { BuildService } from "./builds/build-service";
import { ProjectBuilds } from "./builds/project-builds";
import { runToLog } from "./process/run-to-log";
import { RunService } from "./runs/run-service";
import { RunQueue } from "./runs/run-queue";
import { runActivity } from "./runs/activity";
import { collectRunOptions, startRunBatch, type RunBatchDeps } from "./runs/run-batch";
import { createRunPort } from "./claude/run-port";
import { EvidenceService } from "./evidence/evidence-service";
import { AskpassServer, GitHubProvider } from "@qa/remote";
import { WorkspaceService } from "./workspace/workspace-service";
import { AgentJobStore } from "./agent/agent-job-store";
import { AuthorService } from "./agent/author-service";
import { ClaudeConnectService } from "./claude/claude-connect";
import { createAvocadoMcpServer, routeMcpPorts } from "./claude/mcp-server";
import { McpSocketHost } from "./claude/socket-host";
import { JudgeService, selectCaptures } from "./agent/judge-service";
import { QaJobService } from "./qa/qa-job-service";
import { buildSecretSet, redactText } from "@qa/evidence";
import { QA_WATCH_DOORAY_TOKEN_SECRET } from "@qa/shared";
import { QaJobStore } from "./qa/qa-job-store";
import { QaWatchService } from "./qa/qa-watch-service";
import { QaWatchPoller, wakeClaude } from "./qa/qa-watch-poller";
import { findClaudeDoorayToken, QaDooray } from "./qa/qa-dooray";
import { createSquirrelInstaller } from "./update/native-updater";
import { UpdateService } from "./update/update-service";
import { UPDATE_RELEASE_REPO, UPDATE_SIGNER_TEAM_ID } from "./update/trust";
import { EvidenceExportService } from "./evidence/export-service";
import { UploadService } from "./evidence/upload-service";
import { EvidenceRetention } from "./evidence/retention";
import { rescrubEvidence } from "./evidence/rescrub";
import { createSipsJpegConverter, createSipsShrinker } from "./agent/image";
import { cleanupDrivers } from "./runs/drivers";
import { maestroEnv } from "./setup/setup-service";
import { createMaestroSyntaxCheck } from "./setup/maestro-syntax";
import Anthropic from "@anthropic-ai/sdk";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { appendFileSync, mkdirSync } from "node:fs";
import { userInfo } from "node:os";

const devServerUrl = app.isPackaged ? undefined : process.env["ELECTRON_RENDERER_URL"];
const rendererIndex = join(__dirname, "../renderer/index.html");
const isAllowed = (url: string): boolean =>
  isAllowedAppUrl(url, { devServerUrl, rendererIndexUrl: pathToFileURL(rendererIndex).href });

// 자동 E2E 는 패키징되지 않은 앱에서만 데이터 폴더를 임시 폴더로 바꾸고, 실제 키체인 대신 테스트 암호화를 쓸 수 있다.
const testUserData = app.isPackaged ? undefined : process.env["QA_USER_DATA_DIR"];
if (testUserData) app.setPath("userData", testUserData);
const useTestCrypto = !app.isPackaged && process.env["QA_E2E_TEST_CRYPTO"] === "1";
// 자동 E2E 가 로컬 서버의 가짜 도구로 설치 흐름을 시험할 때만 쓴다(패키징된 앱은 무시).
const testToolsFile = app.isPackaged ? undefined : process.env["QA_E2E_TOOLS_FILE"];
// 자동 E2E 가 가짜 GitHub API 서버를 쓸 때만(패키징된 앱은 무시).
const testGitHubApi = app.isPackaged ? undefined : process.env["QA_E2E_GITHUB_API"];
const testGitHubWeb = app.isPackaged ? undefined : process.env["QA_E2E_GITHUB_WEB"];

function secretCrypto(): SecretCrypto {
  if (!useTestCrypto) return safeStorageCrypto;
  console.warn("[qa] QA_E2E_TEST_CRYPTO=1: 테스트 전용 암호화를 쓴다. 실제 사용 금지.");
  return createTestOnlyCrypto();
}

// 모든 렌더러를 샌드박스로 강제한다. ready 전에 호출해야 한다.
app.enableSandbox();

app.on("web-contents-created", (_event, contents) => {
  hardenWebContents(contents, isAllowed);
});

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "Avocado",
    show: false,
    // Liquid Glass(ADR 0028): 창 바닥은 macOS 사이드바 재질이다. 렌더러 바탕을 투명하게 두고,
    // 떠 있는 사이드바 안쪽만 재질이 비치게 하고 나머지는 렌더러가 창 바탕색으로 칠한다
    backgroundColor: "#00000000",
    vibrancy: "sidebar",
    visualEffectState: "followWindow",
    // 제목 표시줄을 숨기고 신호등 버튼을 떠 있는 사이드바의 머리(52px, 창 끌기 영역) 가운데에 둔다
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 22, y: 19 },
    webPreferences: secureWebPreferences(join(__dirname, "../preload/index.js")),
  });
  win.once("ready-to-show", () => win.show());
  if (devServerUrl) {
    // 개발 모드에서는 렌더러 콘솔(CSP 위반 포함)을 터미널로 넘겨 바로 보이게 한다.
    win.webContents.on("console-message", (details) => {
      console.log(`[renderer:${details.level}] ${details.message}`);
    });
    win.webContents.on("did-finish-load", () => {
      console.log("[renderer] did-finish-load");
    });
    void win.loadURL(devServerUrl);
  } else {
    void win.loadFile(rendererIndex);
  }
  return win;
}

void app.whenReady().then(() => {
  hardenSession(session.defaultSession, devServerUrl);
  const settings = new SettingsService({ dir: app.getPath("userData"), crypto: secretCrypto() });
  settings.init();
  let db: AppDatabase;
  try {
    db = AppDatabase.open(join(app.getPath("userData"), "db.sqlite"));
  } catch (error) {
    // 조용히 새 DB 로 대체하지 않는다. 원인을 보여 주고 종료한다.
    dialog.showErrorBox("로컬 DB를 열 수 없습니다", error instanceof Error ? error.message : String(error));
    app.exit(1);
    return;
  }
  app.on("will-quit", () => db.close());
  const installer = new ToolInstaller({
    toolsDir: join(app.getPath("userData"), "tools"),
    tools: loadToolOverrides(testToolsFile),
    run: runCommand,
  });
  const setup = new SetupService({
    installer,
    run: runCommand,
    env: { HOME: app.getPath("home"), ANDROID_HOME: process.env["ANDROID_HOME"] },
  });
  // iOS 실기기(agent-device, ADR 0034): 상태·러너 빌드는 앱 데이터 안에 둔다
  const agentDevice = new AgentDevice({
    entry: () => installer.agentDeviceEntry(),
    nodeBin: process.execPath,
    root: join(app.getPath("userData"), "agent-device"),
    home: app.getPath("home"),
    run: runCommand,
    runToLog,
  });
  const iosDevice = new IosDeviceService({
    run: runCommand,
    agentDevice,
    signingTeam: () => settings.getSettings().settings.devices.iosSigningTeam,
    toolInstalled: () => installer.status("agent-device").installed,
    installTool: async () => {
      await installer.install("agent-device");
    },
  });
  const devices = new DeviceService({
    iosPhysical: () => iosDevice.list(),
    run: runCommand,
    spawnDetached,
    androidHome: process.env["ANDROID_HOME"] || join(app.getPath("home"), "Library", "Android", "sdk"),
    locale: () => settings.getSettings().settings.devices.locale,
    logDir: join(app.getPath("userData"), "logs"),
    // 실행·플로우 만들기가 기기를 쓰는 동안에는 지우지 않는다(runs·author 는 아래에서 만든다)
    busy: (): string | null => authorBusy() ?? runBusy(),
  });
  const builds = new BuildService({
    db,
    run: runCommand,
    devices,
    buildsDir: join(app.getPath("userData"), "builds"),
    logDir: join(app.getPath("userData"), "logs"),
    androidHome: process.env["ANDROID_HOME"] || join(app.getPath("home"), "Library", "Android", "sdk"),
    home: app.getPath("home"),
  });
  // 로컬 워크스페이스(ADR 0036): GitHub 저장소 없이 이 Mac 에서 혼자 쓴다
  const localWorkspaceDir = join(app.getPath("userData"), "local-workspace");
  const pick = async (options: Electron.OpenDialogOptions): Promise<string | null> => {
    const window = BrowserWindow.getFocusedWindow();
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  };
  const buildPickers = {
    pickArtifact: () =>
      pick({
        title: "시뮬레이터용 .app 또는 .apk 선택",
        // .app 은 패키지라 파일처럼 고를 수 있다. treatPackageAsDirectory 를 켜면 고르지 못하고 안으로 들어간다.
        properties: ["openFile", "openDirectory"],
        filters: [{ name: "앱 빌드", extensions: ["app", "apk"] }],
      }),
    pickScript: () => pick({ title: "빌드 스크립트 선택", properties: ["openFile"] }),
    // 폴더를 고르거나, .xcworkspace·.xcodeproj(패키지)를 파일처럼 고른다
    pickProject: () => pick({ title: "Xcode 프로젝트 폴더 선택", properties: ["openDirectory", "openFile"], message: "프로젝트 폴더 또는 .xcworkspace·.xcodeproj 를 고릅니다" }),
  };
  const accountSecrets = (appName: string): Record<string, string> => {
    const prefix = `account:${appName}:`;
    const out: Record<string, string> = {};
    for (const item of settings.listSecrets().items) {
      if (!item.stored || !item.name.startsWith(prefix)) continue;
      const value = settings.getSecret(item.name);
      if (value !== null) out[item.name.slice(prefix.length)] = value;
    }
    return out;
  };
  // 실행이 끝난 뒤의 후처리(화면 판정). RunService 보다 뒤에 만들어지므로 나중에 이어 붙인다
  let onRunFinished: (runId: string) => void = () => undefined;
  const runs = new RunService({
    onFinished: (runId) => onRunFinished(runId),
    iosDevice: {
      agentDevice,
      signingTeam: () => settings.getSettings().settings.devices.iosSigningTeam,
      check: (id) => iosDevice.check(id, false),
      isAppInstalled: (id, bundleId) => iosDevice.isAppInstalled(id, bundleId),
      screenshot: (id, dest) => iosDevice.screenshot(id, dest),
    },
    db,
    devices,
    builds,
    tools: installer,
    accountSecrets,
    // RunService 보다 뒤에 만든 워크스페이스를 실행할 때 읽는다
    accountKeys: (appId: string): readonly string[] => workspace.accounts().apps.find((entry) => entry.app === appId)?.roles.flatMap((role) => role.keys) ?? [],
    redactionSecrets: () =>
      settings
        .listSecrets()
        .items.filter((i) => i.stored)
        .map((i) => settings.getSecret(i.name))
        .filter((v): v is string => v !== null),
    evidenceRoot: join(app.getPath("userData"), "evidence"),
    // qa-jobs/flows: QA 수정 작업이 MCP 로 보낸 플로우를 적어 두는 곳
    trustedFlowRoots: [join(app.getPath("userData"), "workspaces"), localWorkspaceDir, join(app.getPath("userData"), "qa-jobs", "flows")],
    home: app.getPath("home"),
    androidHome: process.env["ANDROID_HOME"] || join(app.getPath("home"), "Library", "Android", "sdk"),
    run: runCommand,
  });
  const runQueue = new RunQueue(runs);
  const runBusy = runActivity(runs, runQueue);
  const runPickers = {
    pickFlow: () => pick({ title: "실행할 Maestro 플로우 선택", properties: ["openFile"], filters: [{ name: "Maestro 플로우", extensions: ["yaml", "yml"] }] }),
  };
  const evidence = new EvidenceService({ db, evidenceRoot: join(app.getPath("userData"), "evidence") });
  // 로컬 증적 보관(PLAN 9.1). 자동 E2E 의 테스트 데이터 폴더에서는 돌리지 않는다
  const retention = new EvidenceRetention({
    db,
    evidenceRoot: join(app.getPath("userData"), "evidence"),
    retentionDays: () => settings.getSettings().settings.evidence.retentionDays,
    log: (entry) => {
      mkdirSync(join(app.getPath("userData"), "logs"), { recursive: true });
      appendFileSync(join(app.getPath("userData"), "logs", "evidence.log"), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });
    },
  });
  if (!testUserData) retention.schedule();
  // 가림 규칙이 바뀌었으면 이미 저장한 가린 사본에도 한 번 다시 적용한다(창이 뜬 뒤, 큰 로그가 있어도 시작을 늦추지 않게)
  setTimeout(() => {
    const logEvidence = (entry: Record<string, unknown>) => {
      mkdirSync(join(app.getPath("userData"), "logs"), { recursive: true });
      appendFileSync(join(app.getPath("userData"), "logs", "evidence.log"), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });
    };
    try {
      const r = rescrubEvidence(join(app.getPath("userData"), "evidence"));
      if (!r.skipped) logEvidence({ service: "evidence-rescrub", ...r });
    } catch (error) {
      logEvidence({ service: "evidence-rescrub", error: error instanceof Error ? error.message : String(error) });
    }
  }, 3000);
  const agentJobs = new AgentJobStore(db);
  agentJobs.recoverInterrupted();
  // GitHub 요청 기록: JSON 한 줄씩, 메서드·경로·상태·시간만(토큰·헤더·본문 없음, CLAUDE.md 4·6장)
  const logDir = join(app.getPath("userData"), "logs");
  const remote = new GitHubProvider({
    token: () => settings.getSecret("githubToken"),
    apiUrl: testGitHubApi,
    webUrl: testGitHubWeb,
    userAgent: `avocado/${app.getVersion()}`,
    log: (entry) => {
      mkdirSync(logDir, { recursive: true });
      appendFileSync(join(logDir, "remote.log"), `${JSON.stringify({ at: new Date().toISOString(), service: "remote", ...entry })}\n`, { mode: 0o600 });
    },
  });
  // git 인증 도우미는 처음 쓸 때 띄우고 앱이 끝날 때 닫는다(ADR 0013)
  let askpass: Promise<AskpassServer> | null = null;
  const getAskpass = () => (askpass ??= AskpassServer.start());
  app.on("will-quit", () => {
    void askpass?.then((s) => s.close());
  });
  // 플로우 만들기는 WorkspaceService 보다 뒤에 만들어지므로 나중에 이어 붙인다
  let authorBusy: () => string | null = () => null;
  const workspace = new WorkspaceService({
    root: join(app.getPath("userData"), "workspaces"),
    source: () => settings.getSettings().settings.workspace.source,
    saveSource: (source) => void settings.setWorkspaceSource(source),
    localDir: localWorkspaceDir,
    localAuthor: userInfo().username,
    remote,
    github: () => settings.getSettings().settings.github,
    token: () => settings.getSecret("githubToken"),
    askpass: getAskpass,
    // 실행·플로우 만들기가 워크스페이스 파일을 쓰는 동안에는 작업 브랜치를 바꾸지 않는다
    busy: (except) => (except !== "author" ? authorBusy() : null) ?? runBusy(),
    checkFlowSyntax: createMaestroSyntaxCheck({ run: runCommand, maestroBin: () => installer.maestroBin(), javaHome: () => installer.javaHome(), home: app.getPath("home") }),
    openFolder: (path) => shell.openPath(path),
    pickImport: (from) =>
      pick(
        from === "file"
          ? { title: "가져올 워크스페이스 zip 선택", properties: ["openFile"], filters: [{ name: "워크스페이스 zip", extensions: ["zip"] }] }
          : { title: "가져올 워크스페이스 폴더 선택", properties: ["openDirectory"], message: "workspace.yaml 이 있는 폴더를 고릅니다" },
      ),
    pickExportPath: async (defaultName) => {
      const window = BrowserWindow.getFocusedWindow();
      const options: Electron.SaveDialogOptions = { title: "워크스페이스 내보내기", defaultPath: join(app.getPath("downloads"), defaultName), filters: [{ name: "zip", extensions: ["zip"] }] };
      const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
      return result.canceled || !result.filePath ? null : result.filePath;
    },
  });
  if (workspace.sourceKind() === "local") {
    // 미리 만들어 둔다. 실패하면 기록하고, 화면이 처음 부르는 workspace:status 가 같은 오류를 보여 준다
    void workspace.ensureLocal().catch((error: unknown) => {
      mkdirSync(logDir, { recursive: true });
      appendFileSync(join(logDir, "workspace.log"), `${JSON.stringify({ at: new Date().toISOString(), service: "workspace", event: "ensure-local-failed", error: error instanceof Error ? error.message : String(error) })}\n`, { mode: 0o600 });
    });
  }
  const androidHome = process.env["ANDROID_HOME"] || join(app.getPath("home"), "Library", "Android", "sdk");
  const author = new AuthorService({
    jobs: agentJobs,
    workspace,
    runs,
    devices,
    builds,
    provider: () => settings.getSettings().settings.agent.provider,
    monthlyBudgetUsd: () => settings.getSettings().settings.agent.monthlyBudgetUsd,
    apiKey: () => settings.getSecret("anthropicApiKey"),
    accountSecrets,
    defaultLocale: () => settings.getSettings().settings.devices.locale,
    // 주소를 명시한다. ANTHROPIC_BASE_URL 같은 셸 환경 변수로 키와 화면 데이터가 다른 곳으로 가지 않게 한다
    createClient: (apiKey) => new Anthropic({ apiKey, baseURL: "https://api.anthropic.com", maxRetries: 2 }),
    // maestro mcp 는 stdio 로만 띄운다(CLAUDE.md 9장). 앱이 관리하는 Maestro·JRE 만 쓰고, 먼저 이 기기의 잔여 드라이버를 정리한다
    connectMaestro: async (device) => {
      const bin = installer.maestroBin();
      const javaHome = installer.javaHome();
      if (!bin || !javaHome) throw new Error("Maestro·JRE 가 설치되지 않았다. 설정 마법사에서 설치한다");
      await cleanupDrivers({ run: runCommand, device, androidHome, kill: (pid, signal) => process.kill(pid, signal) });
      const env = { ...maestroEnv(javaHome, app.getPath("home")), MAESTRO_DRIVER_STARTUP_TIMEOUT: "90000" };
      // --no-viewer: maestro mcp 가 기본으로 여는 로컬 HTTP 뷰어를 끈다(stdio 만, CLAUDE.md 9장). 파일 기준 폴더는 빈 폴더로 둔다
      const workDir = join(app.getPath("userData"), "agent", "mcp-work");
      mkdirSync(workDir, { recursive: true, mode: 0o700 });
      return new StdioClientTransport({
        command: bin,
        args: ["mcp", "--no-viewer", `--working-dir=${workDir}`],
        env: Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined)),
        cwd: workDir,
        stderr: "pipe",
      });
    },
    shrinkImage: createSipsShrinker(runCommand, join(app.getPath("userData"), "tmp")),
    auditDir: join(app.getPath("userData"), "agent"),
  });
  const allSecrets = () =>
    settings
      .listSecrets()
      .items.filter((i) => i.stored)
      .map((i) => settings.getSecret(i.name))
      .filter((v): v is string => v !== null);
  const judge = new JudgeService({
    db,
    jobs: agentJobs,
    runs,
    evidence,
    provider: () => settings.getSettings().settings.agent.provider,
    apiKey: () => settings.getSecret("anthropicApiKey"),
    monthlyBudgetUsd: () => settings.getSettings().settings.agent.monthlyBudgetUsd,
    sampleRate: () => settings.getSettings().settings.agent.judgeSampleRate,
    createClient: (apiKey) => new Anthropic({ apiKey, baseURL: "https://api.anthropic.com", maxRetries: 2 }),
    shrinkImage: createSipsShrinker(runCommand, join(app.getPath("userData"), "tmp")),
    secrets: allSecrets,
    auditDir: join(app.getPath("userData"), "agent"),
    log: (entry) => {
      mkdirSync(logDir, { recursive: true });
      appendFileSync(join(logDir, "agent.log"), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });
    },
  });
  const qaJobStore = new QaJobStore(join(app.getPath("userData"), "qa-jobs", "jobs.json"));
  const qaWatch = new QaWatchService({ file: join(app.getPath("userData"), "qa-jobs", "watch.json"), jobs: qaJobStore });
  const qaDooray = new QaDooray({ token: () => settings.getSecret(QA_WATCH_DOORAY_TOKEN_SECRET), fetch: (url, init) => net.fetch(url, init) });
  const qaJobs = new QaJobService({
    store: qaJobStore,
    devices,
    runs,
    flowsDir: join(app.getPath("userData"), "qa-jobs", "flows"),
    evidenceRoot: join(app.getPath("userData"), "evidence"),
    logsDir: join(app.getPath("userData"), "qa-jobs", "logs"),
    adb: join(androidHome, "platform-tools", "adb"),
    run: runCommand,
    redact: (text) => redactText(text, buildSecretSet(allSecrets())).text,
    accounts: () => {
      const byApp = new Map<string, string[]>();
      for (const item of settings.listSecrets().items) {
        const [kind, appName, key] = item.name.split(":");
        if (!item.stored || kind !== "account" || !appName || !key || item.name === QA_WATCH_DOORAY_TOKEN_SECRET) continue;
        byApp.set(appName, [...(byApp.get(appName) ?? []), key]);
      }
      return [...byApp].map(([appName, keys]) => ({ app: appName, keys }));
    },
    judge: {
      captures: (runId) => {
        const execution = runs.get(runId).executions.at(-1);
        return execution ? selectCaptures(execution, { sampleRate: 1, all: true }).map((c) => c.stepIndex) : [];
      },
      judged: (runId) => {
        const execution = runs.get(runId).executions.at(-1);
        return execution ? judge.list(runId, execution.id) : [];
      },
      start: (runId) => {
        const execution = runs.get(runId).executions.at(-1);
        if (!execution) throw new Error(`실행 기록이 없다: ${runId}`);
        return judge.startClaude(runId, execution.id).total;
      },
    },
  });
  const qaWatchPoller = new QaWatchPoller({
    watch: qaWatch,
    jobs: qaJobStore,
    dooray: qaDooray,
    wake: (prompt, watchApp, watchSettings, signal) => {
      new Notification({ title: "Avocado", body: "Claude Code 가 QA 티켓 처리를 시작한다" }).show();
      return wakeClaude(prompt, watchApp.repoPath, watchSettings.claudePermissionMode, join(app.getPath("userData"), "qa-jobs", "logs", `wake-${Date.now()}.log`), signal);
    },
    log: (line) => {
      mkdirSync(logDir, { recursive: true });
      appendFileSync(join(logDir, "qa-watch.log"), `${JSON.stringify({ at: new Date().toISOString(), line })}\n`, { mode: 0o600 });
    },
  });
  // 확인 간격(1분부터)은 qaWatch 가 가린다. 간격보다 촘촘히 깨워야 1분 간격이 한 번씩 밀리지 않는다
  setInterval(() => void qaWatchPoller.tick(), 20_000).unref();
  onRunFinished = (runId) => void judge.autoJudge(runId);
  authorBusy = () => author.busy();
  // 실행 화면과 밖의 MCP 클라이언트가 같이 쓰는 실행 묶음 입구(ADR 0035)
  const runBatch: RunBatchDeps = {
    workspace,
    builds,
    devices,
    queue: runQueue,
    iosDeviceProblem: async (id) => {
      try {
        const failed = (await iosDevice.check(id, false)).checks.filter((c) => !c.ok);
        return failed.length > 0 ? `iPhone 이 준비되지 않았다: ${failed.map((c) => `${c.label} — ${c.detail}`).join(" / ")}` : null;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    },
    deviceBusy: (device) => (author.activeDeviceId() === device.id ? "플로우 만들기가 이 기기를 쓰고 있다. 끝난 뒤 시작한다" : null) ?? runs.deviceBusy(device),
  };
  // 각자의 Claude 앱 연결(D17, ADR 0022): Claude 앱이 nc 로 이 소켓에 붙어 author 도구를 부른다
  const mcpPort = routeMcpPorts([
    { tools: () => AuthorService.mcpTools(), call: (connection, name, args, signal) => author.mcpCall(connection, name, args, signal) },
    { tools: () => JudgeService.mcpTools(), call: (connection, name, args) => judge.mcpCall(connection, name, args) },
    { tools: () => QaJobService.mcpTools(), call: (connection, name, args, signal) => qaJobs.mcpCall(connection, name, args, signal) },
    { tools: () => QaWatchService.mcpTools(), call: (_connection, name, args) => Promise.resolve(qaWatch.mcpCall(name, args)) },
    createRunPort({
      start: (input, origin) => startRunBatch(runBatch, input, origin),
      options: () => collectRunOptions({ appVersion: app.getVersion(), workspace, devices, builds, busy: () => authorBusy() ?? runBusy() }),
      queue: runQueue,
      holdsJob: (connectionId) => author.holdsConnection(connectionId) || judge.holdsConnection(connectionId),
    }),
  ]);
  const mcpHost = new McpSocketHost({
    socketPath: join(app.getPath("userData"), "mcp", "avocado.sock"),
    createServer: (connectionId, onInitialized) =>
      createAvocadoMcpServer({
        port: mcpPort,
        version: app.getVersion(),
        connectionId,
        onInitialized,
      }),
    onDisconnect: (connectionId) => {
      author.releaseConnection(connectionId);
      judge.releaseConnection(connectionId);
    },
    log: (entry) => {
      mkdirSync(logDir, { recursive: true });
      appendFileSync(join(logDir, "claude.log"), `${JSON.stringify({ at: new Date().toISOString(), service: "claude", ...entry })}\n`, { mode: 0o600 });
    },
  });
  void mcpHost.start();
  app.on("will-quit", () => void mcpHost.close());
  const claude = new ClaudeConnectService({ host: mcpHost, home: app.getPath("home") });
  const toJpeg = createSipsJpegConverter(runCommand, join(app.getPath("userData"), "tmp"));
  // 앱 밖으로 나가는 증적에서 가릴 값: 키체인의 값 + 홈 폴더 경로(로그에 사용자 이름이 남는다, fixtures/README.md). 올리기와 내보내기가 같이 쓴다
  const evidenceSecrets = (): string[] => [...allSecrets(), app.getPath("home")];
  const upload = new UploadService({
    db,
    runs,
    evidence,
    remote,
    uploadApproved: () => settings.getSettings().settings.policy.evidenceUploadApproved,
    source: () => workspace.sourceKind(),
    github: () => settings.getSettings().settings.github,
    secrets: evidenceSecrets,
    toJpeg,
    generator: `Avocado ${app.getVersion()}`,
  });
  // 증적 폴더로 내보내기(ADR 0036 결정 9). 게이트는 올리기와 같고, D11·출처는 보지 않는다
  const exporter = new EvidenceExportService({
    runs,
    evidence,
    secrets: evidenceSecrets,
    toJpeg,
    generator: `Avocado ${app.getVersion()}`,
    pickFolder: () =>
      pick({ title: "증적을 내보낼 폴더 선택", buttonLabel: "여기에 내보내기", defaultPath: app.getPath("downloads"), properties: ["openDirectory", "createDirectory"], message: "고른 폴더 안에 avocado-evidence- 로 시작하는 폴더를 만듭니다" }),
    reveal: (path) => shell.showItemInFolder(path),
    home: app.getPath("home"),
  });
  const update = new UpdateService({
    remote,
    releaseRepo: UPDATE_RELEASE_REPO,
    currentVersion: app.getVersion(),
    arch: process.arch,
    updatesDir: join(app.getPath("userData"), "updates"),
    run: runCommand,
    openPath: (path) => shell.openPath(path),
    showItemInFolder: (path) => shell.showItemInFolder(path),
    signerTeamId: UPDATE_SIGNER_TEAM_ID,
    installer: createSquirrelInstaller(),
    busy: () => authorBusy() ?? runBusy() ?? (builds.activity().running ? "빌드가 진행 중이다" : null),
  });
  // 자동 E2E(패키징 안 된 앱의 테스트 데이터 폴더)에서는 주기 확인을 하지 않는다
  if (!testUserData) update.schedule();
  // 프로젝트 폴더로 빌드(ADR 0025). 워크스페이스의 앱 설정(앱 ID·팀 스킴)과 이 Mac 의 설정(폴더)을 쓴다
  const projectBuilds = new ProjectBuilds({
    run: runCommand,
    runLogged: runToLog,
    env: (extra) => builds.toolEnv(extra),
    logDir: join(app.getPath("userData"), "logs"),
    derivedDir: join(app.getPath("userData"), "derived"),
    links: { get: (a) => settings.projectLink(a), set: (a, link) => void settings.setProjectLink(a, link) },
    hints: (a) => workspace.buildHints(a),
    register: (a, artifact, origin) => builds.registerPath(a, artifact, origin),
    exclusive: (info, fn) => builds.exclusive(info, fn),
  });
  registerIpcHandlers(
    ipcMain,
    createHandlers({ settings, db, setup, devices, builds, buildPickers, projectBuilds, runs, iosDevice, runPickers, runBatch, evidence, upload, exporter, remote, workspace, agentJobs, author, judge, claude, update, qaJobs, qaWatch, qaDooray, importDoorayToken: () => {
      const token = findClaudeDoorayToken(join(app.getPath("home"), ".claude.json"));
      if (token) settings.setSecret(QA_WATCH_DOORAY_TOKEN_SECRET, token);
      return token !== null;
    }, retryQaJob: (jobId, note) => qaWatchPoller.retry(jobId, note), cancelQaJob: () => {
      const ticket = qaWatchPoller.cancel();
      // 끊긴 실행은 끝을 알리지 못한다. 진행 중으로 남으면 다음 확인을 막으므로 여기서 멈춤으로 적는다
      const at = new Date().toISOString();
      for (const job of qaJobStore.list().filter((j) => j.status === "running")) {
        qaJobStore.put({ ...job, status: "stopped", events: [...job.events, { at, stage: job.stage, message: `사람이 Avocado 에서 실행을 취소했다(${ticket}).` }], updatedAt: at });
      }
    }, pickFolder: () => pick({ title: "고칠 앱의 저장소 폴더 선택", properties: ["openDirectory"] }) }),
    isAllowed,
  );
  createMainWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
