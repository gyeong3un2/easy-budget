// 가계부 이모지 선택 바텀시트. 프리셋 그리드에서 하나 고르면 onPick 호출 후 닫힘.
const PRESET = ["📒", "🏠", "👛", "💳", "✈️", "🍚", "🛒", "🎁", "📚", "🚗", "🏦", "💰", "🎮", "🏥", "🐶", "❤️"];

export default function EmojiPickerSheet({
  current,
  onPick,
  onClose,
}: {
  current?: string;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-3">이모지 선택</p>
        <div className="grid grid-cols-8 gap-2">
          {PRESET.map((e) => (
            <button
              key={e}
              onClick={() => { onPick(e); onClose(); }}
              className={`aspect-square rounded-xl text-2xl flex items-center justify-center border ${
                e === current ? "border-[color:var(--accent)] bg-[color:var(--bg-accent)]" : "border-neutral-200"
              }`}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
