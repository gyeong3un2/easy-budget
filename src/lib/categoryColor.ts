// 카테고리 색점: Category.color(tabler 색 키)를 실제 hex로 매핑한다.
// 리스트·분석·달력·빠른입력 등 어디서든 같은 색 규칙을 공유하기 위한 단일 소스.
const TABLER_HEX: Record<string, string> = {
  red: "#f04452",
  amber: "#f59e0b",
  green: "#10b981",
  teal: "#14b8a6",
  blue: "#3182f6",
  purple: "#8b5cf6",
  pink: "#ec4899",
  gray: "#8b95a1",
  coral: "#ff7a59",
  orange: "#f97316",
  cyan: "#06b6d4",
  indigo: "#6366f1",
};

const FALLBACK = "#8b95a1";

/** tabler 색 키 → hex. 알 수 없으면 회색. */
export function catHex(color?: string): string {
  if (!color) return FALLBACK;
  return TABLER_HEX[color] ?? FALLBACK;
}

/** 색점 아이콘 칩용: 배경은 색을 옅게, 글자/아이콘은 색 그대로. */
export function catChipStyle(color?: string): { background: string; color: string } {
  const hex = catHex(color);
  return { background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex };
}
