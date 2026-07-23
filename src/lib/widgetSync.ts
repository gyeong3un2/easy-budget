import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { Ledger } from "../types";

// 위젯이 읽을 장부 목록(민감 정보 없음: id/name/icon만)을 App Group에 쓴다.
// 네이티브에서만 동작(웹은 no-op).
export async function syncLedgersToWidget(ledgers: Ledger[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const slim = ledgers
    .filter((l) => l.id)
    .map((l) => ({ id: l.id!, name: l.name, icon: l.icon ?? "" }));
  await Preferences.set({ key: "widgetLedgers", value: JSON.stringify(slim) });
}
