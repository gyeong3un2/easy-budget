export function abbrevKRW(n: number): string {
  if (n >= 10000) {
    const man = Math.round(n / 1000) / 10; // 17000 -> 1.7, 30000 -> 3
    return `${man}만`;
  }
  if (n >= 1000) return `${Math.round(n / 1000)}천`;
  return String(n);
}
