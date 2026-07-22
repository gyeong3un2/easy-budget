import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SendIntent } from "send-intent";
import { normalizeSharedText } from "../lib/shareIntake";

// 네이티브(iOS)에서만 동작. 공유로 앱이 열리면 공유 텍스트를 한 줄로 정규화해 반환한다.
// 웹에서는 항상 sharedText=null (no-op).
//
// send-intent(iOS)는 공유 시 window의 "sendIntentReceived" 이벤트를 발생시키고,
// 텍스트는 결과의 title(웹URL은 url) 필드로 들어온다. 콜드 스타트 시 이벤트를 놓칠 수 있어
// 마운트 시 1회 직접 조회도 함께 한다. (플러그인 README 권장)
export function useShareIntake() {
  const [sharedText, setSharedText] = useState<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    async function check() {
      try {
        const result = await SendIntent.checkSendIntentReceived();
        const raw = (result?.title ?? (result as { url?: string })?.url ?? "") as string;
        const text = normalizeSharedText(raw);
        if (!cancelled && text) setSharedText(text);
      } catch {
        // 대기 중인 공유가 없으면 예외/빈 결과 → 무시
      }
    }

    check(); // 콜드 스타트(공유로 앱이 처음 켜진 경우)
    const handler = () => { check(); };
    window.addEventListener("sendIntentReceived", handler);
    return () => { cancelled = true; window.removeEventListener("sendIntentReceived", handler); };
  }, []);

  return { sharedText, clear: () => setSharedText(null) };
}
