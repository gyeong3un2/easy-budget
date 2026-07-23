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

// URL 쿼리에서 특정 파라미터 값을 꺼낸다(디코드). 없으면 null.
function queryParam(rawUrl: string, name: string): string | null {
  const qIndex = rawUrl.indexOf("?");
  if (qIndex < 0) return null;
  for (const pair of rawUrl.slice(qIndex + 1).split("&")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    if (pair.slice(0, eq) === name) return decode(pair.slice(eq + 1)) || null;
  }
  return null;
}

export interface AddIntent {
  text: string;            // 프리필 텍스트("" = 빈 시트)
  ledgerId: string | null; // 대상 장부(null = 현재 장부)
}

// 딥링크 URL을 시트 열기 의도로 변환한다.
// - simplebudget://add[?ledger=<id>][&title=..] → { text, ledgerId }
// - simplebudget://?title=...                   → { text, ledgerId: null }(공유)
// - 그 외/빈 값                                  → null(무동작)
export function parseIntent(rawUrl: string | null | undefined): AddIntent | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith("simplebudget://add")) {
    return { text: queryText(rawUrl), ledgerId: queryParam(rawUrl, "ledger") };
  }
  if (rawUrl.includes("?")) {
    const t = queryText(rawUrl);
    return t !== "" ? { text: t, ledgerId: null } : null;
  }
  return null;
}
