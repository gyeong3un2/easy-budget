import { ICON_CHOICES } from "./CategoryEditSheet";
import BottomSheet from "./BottomSheet";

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
    <BottomSheet onClose={onClose}>
        <p className="text-[15px] font-medium mb-3">아이콘 선택</p>
        <div className="grid grid-cols-6 gap-1.5 max-h-56 overflow-y-auto">
          {ICON_CHOICES.map((ic) => (
            <button key={ic} onClick={() => { onPick(ic); onClose(); }} aria-label={ic}
              className={`aspect-square rounded-lg flex items-center justify-center border ${
                ic === current ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-[color:var(--line)] text-[color:var(--sub)]"
              }`}>
              <i className={`ti ti-${ic} text-lg`} aria-hidden="true" />
            </button>
          ))}
        </div>
    </BottomSheet>
  );
}
