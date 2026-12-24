// crypto.randomUUID는 secure context(HTTPS·localhost)에서만 존재한다.
// 폰에서 LAN IP(http://192.168.x.x)로 접속하면 비보안 컨텍스트라 undefined → 호출 시 크래시.
// realtime 채널 이름 등 고유 문자열이 필요할 뿐이므로 안전한 폴백을 둔다.
export function uid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// DB uuid 컬럼에 넣을 id. uid()의 폴백은 uuid 형식이 아니라 쓸 수 없다.
// getRandomValues는 비보안 컨텍스트에서도 존재한다.
export function uuid(): string {
  if (typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
