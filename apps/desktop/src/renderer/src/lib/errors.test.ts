import { describe, expect, it } from "vitest";
import { splitLines } from "./errors";

describe("splitLines", () => {
  it("문장 끝과 번호 앞에서 끊고, 파일 이름과 버전의 점은 끊지 않는다", () => {
    expect(splitLines("사람 확인 필요. 원인: A.kt가 5.13.0에서 고정한다(운영도 같음). 물어볼 것: ① 팝업인가 ② 어디서 가져올까\n브랜치는 만들지 않음.")).toEqual([
      "사람 확인 필요.",
      "원인: A.kt가 5.13.0에서 고정한다(운영도 같음).",
      "물어볼 것:",
      "① 팝업인가",
      "② 어디서 가져올까",
      "브랜치는 만들지 않음.",
    ]);
  });
});
