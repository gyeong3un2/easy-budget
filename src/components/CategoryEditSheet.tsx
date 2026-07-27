import { useState } from "react";
import BottomSheet from "./BottomSheet";

// 가계부에 흔한 카테고리용 Tabler 아이콘 큐레이션
export const ICON_CHOICES = [
  "tools-kitchen-2", "meat", "salad", "coffee", "cup", "cake", "beer", "ice-cream",
  "bus", "car", "train", "plane", "bike", "walk", "gas-station",
  "shopping-bag", "shopping-cart", "building-store", "shirt", "gift",
  "home", "bulb", "bolt", "wifi", "device-mobile", "droplet",
  "heartbeat", "pill", "first-aid-kit", "stethoscope",
  "movie", "music", "device-gamepad-2", "book", "ticket", "palette",
  "cash", "wallet", "credit-card", "coin", "pig-money", "receipt",
  "paw", "baby-carriage", "school", "briefcase", "star", "heart", "dots",
];

// 카테고리 색 팔레트 (tabler 색 키 → hex). categoryColor.catHex와 키를 맞춘다.
export const COLOR_CHOICES: [string, string][] = [
  ["red", "#f04452"], ["orange", "#f97316"], ["amber", "#f59e0b"], ["green", "#10b981"],
  ["teal", "#14b8a6"], ["cyan", "#06b6d4"], ["blue", "#3182f6"], ["indigo", "#6366f1"],
  ["purple", "#8b5cf6"], ["pink", "#ec4899"], ["coral", "#ff7a59"], ["gray", "#8b95a1"],
];

export default function CategoryEditSheet({
  title,
  initialName,
  initialIcon,
  initialColor = "gray",
  onClose,
  onSave,
}: {
  title: string;
  initialName: string;
  initialIcon: string;
  initialColor?: string;
  onClose: () => void;
  onSave: (name: string, icon: string, color: string) => void | Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState(initialIcon);
  const [color, setColor] = useState(initialColor);
  const hex = (COLOR_CHOICES.find(([k]) => k === color)?.[1]) ?? "#8b95a1";

  return (
    <BottomSheet onClose={onClose} footer={
      <button onClick={() => name.trim() && onSave(name.trim(), icon, color)} disabled={!name.trim()}
        className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3.5 text-sm font-bold">
        <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
      </button>
    }>
        <p className="text-[15px] font-bold mb-3">{title}</p>

        {/* 미리보기 + 이름 */}
        <div className="flex items-center gap-3 mb-4">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
            <i className={`ti ti-${icon} text-2xl`} aria-hidden="true" />
          </span>
          <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} placeholder="카테고리 이름" autoFocus
            className="flex-1 px-3.5 py-3 bg-[color:var(--chip)] border border-[color:var(--line)] rounded-xl text-[15px] outline-none focus:border-[color:var(--accent)]" />
        </div>

        <p className="text-[11px] text-[color:var(--sub)] mb-2">색상</p>
        <div className="flex flex-wrap gap-2.5 mb-4">
          {COLOR_CHOICES.map(([key, c]) => (
            <button key={key} onClick={() => setColor(key)} aria-label={key}
              className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-90"
              style={{ background: c, boxShadow: color === key ? `0 0 0 2px var(--card), 0 0 0 4px ${c}` : "none" }}>
              {color === key && <i className="ti ti-check text-white text-sm" aria-hidden="true" />}
            </button>
          ))}
        </div>

        <p className="text-[11px] text-[color:var(--sub)] mb-2">아이콘</p>
        <div className="grid grid-cols-6 gap-1.5 max-h-52 overflow-y-auto mb-4">
          {ICON_CHOICES.map((ic) => (
            <button key={ic} onClick={() => setIcon(ic)} aria-label={ic}
              className="aspect-square rounded-xl flex items-center justify-center border transition-colors"
              style={icon === ic ? { background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex, borderColor: hex } : { borderColor: "var(--line)", color: "var(--sub)" }}>
              <i className={`ti ti-${ic} text-lg`} aria-hidden="true" />
            </button>
          ))}
        </div>
    </BottomSheet>
  );
}
