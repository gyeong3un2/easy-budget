import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { SendIntent } from "send-intent";
import { normalizeSharedText } from "../lib/shareIntake";

// 네이티브(iOS)에서만 동작. 공유로 앱이 열리면 공유 텍스트를 한 줄로 정규화해 반환한다.
// 웹에서는 항상 sharedText=null (no-op).
export function useShareIntake() {
  const [sharedText, setSharedText] = useState<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    async function check() {
      try {
        const result = await SendIntent.checkSendIntentReceived();
        const raw = (result?.title ?? (result as { url?: string })?.url ?? "") as string;
        let decoded = raw;
        try { decoded = decodeURIComponent(raw); } catch { /* raw 그대로 사용 */ }
        const text = normalizeSharedText(decoded);
        if (!cancelled && text) setSharedText(text);
      } catch {
        // 대기 중인 공유가 없으면 예외 → 무시
      }
    }

    check(); // cold start (공유로 앱이 처음 켜진 경우)
    const handle = App.addListener("appUrlOpen", () => { check(); }); // 실행 중 공유
    return () => { cancelled = true; handle.then((h) => h.remove()); };
  }, []);

  return { sharedText, clear: () => setSharedText(null) };
}
