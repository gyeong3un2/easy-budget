// pill 스타일 선택 UI. 단일/다중 선택 상태는 부모가 isActive/onPick으로 관리한다.
export interface ChipOption {
  id: string;
  label: string;
  icon?: string;
}

export default function ChipSelect({
  options,
  isActive,
  onPick,
}: {
  options: ChipOption[];
  isActive: (id: string) => boolean;
  onPick: (id: string) => void;
}) {
  return (
    <div className="flex gap-1.5 justify-center flex-wrap">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onPick(o.id)}
          className={`text-xs rounded-full px-2.5 py-1 border flex items-center gap-1 ${
            isActive(o.id)
              ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]"
              : "border-[color:var(--line)] text-[color:var(--sub)]"
          }`}
        >
          {o.icon && <i className={`ti ti-${o.icon} text-sm`} aria-hidden="true" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
