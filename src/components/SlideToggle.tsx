// 흰 인디케이터가 선택 칸으로 미끄러지는 세그먼트 토글(2+ 옵션).
export default function SlideToggle<T extends string>({
  options, value, onChange, rounded = "full", textClass = "text-xs", className,
}: {
  options: { key: T; label: string; activeText?: string }[];
  value: T;
  onChange: (v: T) => void;
  rounded?: "full" | "md";
  textClass?: string;
  className?: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const outer = rounded === "full" ? "rounded-full" : "rounded-lg";
  const inner = rounded === "full" ? "rounded-full" : "rounded-md";
  return (
    <div className={`relative flex bg-[color:var(--chip)] p-1 ${outer} ${className ?? ""}`}>
      <div className={`absolute bg-[color:var(--card)] ${inner} shadow-sm transition-transform duration-200 ease-out`}
        style={{ top: 4, bottom: 4, left: 4, width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(calc(${idx} * 100%))` }}
        aria-hidden="true" />
      {options.map((o) => (
        <button key={o.key} type="button" onClick={() => onChange(o.key)}
          className={`relative z-10 flex-1 text-center py-1.5 ${textClass} transition-colors ${value === o.key ? `font-semibold ${o.activeText ?? "text-[color:var(--accent)]"}` : "text-[color:var(--sub)]"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
