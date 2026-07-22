// 공유된 원문 텍스트를 한 줄 입력값으로 정규화한다.
// (QuickAddSheet의 입력은 한 줄 <input>이므로 개행/연속 공백을 한 칸으로 접는다.)
// 향후 결제 문자 파싱(paymentParser)이 이 자리에서 끼어들 예정.
export function normalizeSharedText(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}

function decode(v: string | undefined): string {
  if (!v) return "";
  try { return decodeURIComponent(v); } catch { return v; }
}

// URL 쿼리에서 title(웹URL 공유면 url) 값을 꺼내 한 줄로 정규화. 없으면 "".
function queryText(rawUrl: string): string {
  const qIndex = rawUrl.indexOf("?");
  if (qIndex < 0) return "";
  const map: Record<string, string> = {};
  for (const pair of rawUrl.slice(qIndex + 1).split("&")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    map[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
  return normalizeSharedText(decode(map["title"] || map["url"] || ""));
}

// 딥링크 URL을 시트 열기 의도로 변환한다.
// - simplebudget://add        → "" (빈 지출 시트)
// - simplebudget://add?title= → 그 텍스트로 프리필
// - simplebudget://?title=... → 공유 텍스트(없으면 null)
// - 그 외/빈 값               → null (무동작)
export function parseIntent(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith("simplebudget://add")) {
    return queryText(rawUrl); // 쿼리 없으면 ""
  }
  if (rawUrl.includes("?")) {
    const t = queryText(rawUrl);
    return t !== "" ? t : null;
  }
  return null;
}
