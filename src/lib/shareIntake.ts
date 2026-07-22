// 공유된 원문 텍스트를 한 줄 입력값으로 정규화한다.
// (QuickAddSheet의 입력은 한 줄 <input>이므로 개행/연속 공백을 한 칸으로 접는다.)
// 향후 결제 문자 파싱(paymentParser)이 이 자리에서 끼어들 예정.
export function normalizeSharedText(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}
