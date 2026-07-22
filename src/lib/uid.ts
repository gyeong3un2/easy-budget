// crypto.randomUUID는 secure context(HTTPS·localhost)에서만 존재한다.
// 폰에서 LAN IP(http://192.168.x.x)로 접속하면 비보안 컨텍스트라 undefined → 호출 시 크래시.
// realtime 채널 이름 등 고유 문자열이 필요할 뿐이므로 안전한 폴백을 둔다.
export function uid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
