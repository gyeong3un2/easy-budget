import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { parseIntent } from "../lib/shareIntake";

// 네이티브(iOS)에서만 동작. 딥링크(위젯 add / 공유)로 앱이 열리면 시트 오픈 값을 반환한다.
// 반환: null=무동작, ""=빈 지출 시트, "텍스트"=프리필. 웹에서는 항상 null (no-op).
export function useShareIntake() {
  const [sharedText, setSharedText] = useState<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    function apply(url: string | undefined) {
      const intent = parseIntent(url);
      if (!cancelled && intent !== null) setSharedText(intent);
    }

    App.getLaunchUrl().then((res) => apply(res?.url)).catch(() => {}); // 콜드 스타트
    const handlePromise = App.addListener("appUrlOpen", (event) => apply(event.url)); // 실행 중

    return () => { cancelled = true; handlePromise.then((h) => h.remove()); };
  }, []);

  return { sharedText, clear: () => setSharedText(null) };
}
