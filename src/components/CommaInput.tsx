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
    <input
      inputMode="numeric"
      value={text}
      placeholder={placeholder}
      className={className}
      onChange={(e) => {
        const digits = e.target.value.replace(/[^0-9]/g, "");
        const n = digits ? Number(digits) : 0;
        setText(n ? n.toLocaleString() : "");
      }}
      onBlur={() => onCommit(Number(text.replace(/[^0-9]/g, "")) || 0)}
    />
  );
}
