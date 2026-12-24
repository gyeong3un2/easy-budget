// 사용자에게 그대로 보여줄 문구를 가진 오류.
export class UserError extends Error {}

const KNOWN: [string, string][] = [
  ["installment_not_found", "이미 삭제되거나 중단된 할부예요."],
  ["installment_changed", "그 사이 할부 기록이 바뀌었어요. 다시 시도해 주세요."],
];

export function errorMessage(e: unknown): string {
  if (e instanceof UserError) return e.message;
  const { code, message = "" } = (e ?? {}) as { code?: string; message?: string };
  if (code === "PGRST202") return "서버 업데이트가 아직 적용되지 않아 처리하지 못했어요.";
  return KNOWN.find(([k]) => message.includes(k))?.[1] ?? "처리하지 못했어요. 연결을 확인하고 다시 시도해 주세요.";
}
