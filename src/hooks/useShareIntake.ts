import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { parseIntent, type AddIntent } from "../lib/shareIntake";

// 네이티브(iOS)에서만 동작. 딥링크(위젯/공유)로 앱이 열리면 열기 의도를 반환한다.
// intent=null → 무동작. 웹에서는 항상 null (no-op).
export function useShareIntake() {
  const [intent, setIntent] = useState<AddIntent | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    function apply(url: string | undefined) {
      const next = parseIntent(url);
      if (!cancelled && next !== null) setIntent(next);
    }

    App.getLaunchUrl().then((res) => apply(res?.url)).catch(() => {}); // 콜드 스타트
    const handlePromise = App.addListener("appUrlOpen", (event) => apply(event.url)); // 실행 중

    return () => { cancelled = true; handlePromise.then((h) => h.remove()); };
  }, []);

  return { intent, clear: () => setIntent(null) };
}
