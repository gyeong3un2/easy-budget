import { useState } from "react";

// 숫자를 입력하면 즉시 천단위 콤마로 표시하는 입력창. 값은 순수 숫자로 다룸.
export default function CommaInput({
  value,
  onCommit,
  placeholder,
  className,
}: {
  value: number;
  onCommit: (n: number) => void;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState(value ? value.toLocaleString() : "");
  return (
    <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
      inputMode="numeric"
      value={text}
      placeholder={placeholder}
      className={className}
      onChange={(e) => {
        const digits = e.target.value.replace(/[^0-9]/g, "");
        const n = digits ? Number(digits) : 0;
        setText(n ? n.toLocaleString() : "");
        onCommit(n); // 입력 즉시 반영 (blur 기다리지 않아 저장 버튼이 바로 활성화됨)
      }}
      onBlur={() => onCommit(Number(text.replace(/[^0-9]/g, "")) || 0)}
    />
  );
}
