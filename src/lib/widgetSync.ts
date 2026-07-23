import { Capacitor, registerPlugin } from "@capacitor/core";
import { Ledger } from "../types";

// 커스텀 네이티브 플러그인(WidgetBridgePlugin.swift): 장부 목록 JSON을 App Group에 쓰고 위젯 리로드.
interface WidgetBridgePlugin {
  setLedgers(options: { json: string }): Promise<void>;
}
const WidgetBridge = registerPlugin<WidgetBridgePlugin>("WidgetBridge");

// 위젯이 읽을 장부 목록(민감 정보 없음: id/name/icon만)을 App Group에 공유한다.
// 네이티브에서만 동작(웹은 no-op).
export async function syncLedgersToWidget(ledgers: Ledger[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const slim = ledgers
    .filter((l) => l.id)
    .map((l) => ({ id: l.id!, name: l.name, icon: l.icon ?? "" }));
  try {
    await WidgetBridge.setLedgers({ json: JSON.stringify(slim) });
  } catch {
    // 플러그인 미등록/네이티브 오류는 무시(위젯은 다음 갱신 때 반영)
  }
}
