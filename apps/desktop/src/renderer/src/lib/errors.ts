/** IPC 오류 메시지에서 Electron 이 붙이는 접두어를 떼어 사람이 읽을 부분만 남긴다. */
export function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, "");
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * 한 문단으로 온 기록을 읽기 좋게 줄 단위로 나눈다. 문장 끝과 ①②③ 같은 번호 앞, 이미 있는 줄바꿈에서 끊는다.
 * 파일 이름이나 버전의 점(`A.kt`, `5.13.0`)은 뒤에 공백이 없어 끊지 않는다.
 */
export function splitLines(text: string): string[] {
  return text
    .split(/\n+|(?<=[.?!])\s+|\s+(?=[\u2460-\u2473])/)
    .map((line) => line.trim())
    .filter(Boolean);
}
