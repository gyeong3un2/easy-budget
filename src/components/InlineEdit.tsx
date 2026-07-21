import { useState } from "react";

// 평소엔 값 + 연필 버튼만 보이고, 연필을 누르면 그 자리에서 입력창(저장/취소)으로 토글되는 인라인 편집.
export default function InlineEdit({
  value,
  onSave,
  placeholder,
  className,
}: {
  value: string;
  onSave: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing) {
    return (
      <span className={`flex items-center gap-1.5 ${className ?? ""}`}>
        <span className="flex-1 truncate">
          {value || <span className="text-neutral-400">{placeholder}</span>}
        </span>
        <button aria-label="수정" onClick={() => { setDraft(value); setEditing(true); }}>
          <i className="ti ti-edit text-neutral-300 text-base" aria-hidden="true" />
        </button>
      </span>
    );
  }

  const commit = () => { const v = draft.trim(); if (v) onSave(v); setEditing(false); };
  return (
    <span className={`flex items-center gap-1.5 ${className ?? ""}`}>
      <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
        className="flex-1 min-w-0 outline-none border-b border-neutral-300" />
      <button aria-label="저장" onClick={commit}>
        <i className="ti ti-check text-[color:var(--accent)] text-base" aria-hidden="true" />
      </button>
      <button aria-label="취소" onClick={() => setEditing(false)}>
        <i className="ti ti-x text-neutral-300 text-base" aria-hidden="true" />
      </button>
    </span>
  );
}
