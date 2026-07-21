import { ICON_CHOICES } from "./CategoryEditSheet";

// 가계부 아이콘 선택 바텀시트. 카테고리와 같은 Tabler 아이콘 세트를 재사용한다.
export default function IconPickerSheet({
  current,
  onPick,
  onClose,
}: {
  current?: string;
  onPick: (icon: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-3">아이콘 선택</p>
        <div className="grid grid-cols-6 gap-1.5 max-h-56 overflow-y-auto">
          {ICON_CHOICES.map((ic) => (
            <button key={ic} onClick={() => { onPick(ic); onClose(); }} aria-label={ic}
              className={`aspect-square rounded-lg flex items-center justify-center border ${
                ic === current ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-500"
              }`}>
              <i className={`ti ti-${ic} text-lg`} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
