import { useState } from "react";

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

export default function CategoryEditSheet({
  title,
  initialName,
  initialIcon,
  onClose,
  onSave,
}: {
  title: string;
  initialName: string;
  initialIcon: string;
  onClose: () => void;
  onSave: (name: string, icon: string) => void | Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState(initialIcon);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-3">{title}</p>

        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="카테고리 이름" autoFocus
          className="w-full px-3.5 py-3 border border-[color:var(--accent)] rounded-xl text-[15px] outline-none mb-3.5" />

        <p className="text-[11px] text-neutral-400 mb-2">아이콘</p>
        <div className="grid grid-cols-6 gap-1.5 max-h-56 overflow-y-auto mb-4">
          {ICON_CHOICES.map((ic) => (
            <button key={ic} onClick={() => setIcon(ic)} aria-label={ic}
              className={`aspect-square rounded-lg flex items-center justify-center border ${icon === ic ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-500"}`}>
              <i className={`ti ti-${ic} text-lg`} aria-hidden="true" />
            </button>
          ))}
        </div>

        <button onClick={() => name.trim() && onSave(name.trim(), icon)} disabled={!name.trim()}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
