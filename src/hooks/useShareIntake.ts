import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { normalizeSharedText } from "../lib/shareIntake";

// Share Extension이 여는 딥링크: simplebudget://?title=<encoded text>&type=text/plain&url=...
// 그 URL의 title(웹URL 공유면 url) 쿼리값을 꺼내 한 줄로 정규화한다.
function decode(v: string | undefined): string {
  if (!v) return "";
  try { return decodeURIComponent(v); } catch { return v; }
}

function extractSharedText(rawUrl: string | undefined): string {
  if (!rawUrl) return "";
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

// 네이티브(iOS)에서만 동작. 공유로 앱이 열리면 공유 텍스트를 반환한다.
// 웹에서는 항상 sharedText=null (no-op).
export function useShareIntake() {
  const [sharedText, setSharedText] = useState<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    // 콜드 스타트: 공유로 앱이 처음 켜진 경우(리스너 등록 전에 열릴 수 있으므로 launchUrl 확인)
    App.getLaunchUrl()
      .then((res) => {
        const text = extractSharedText(res?.url);
        if (!cancelled && text) setSharedText(text);
      })
      .catch(() => {});

    // 실행 중 공유
    const handlePromise = App.addListener("appUrlOpen", (event) => {
      const text = extractSharedText(event.url);
      if (!cancelled && text) setSharedText(text);
    });

    return () => { cancelled = true; handlePromise.then((h) => h.remove()); };
  }, []);

  return { sharedText, clear: () => setSharedText(null) };
}
