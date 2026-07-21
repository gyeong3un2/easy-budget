import { useEffect, useRef, useState } from "react";
import { createInvite } from "../lib/api";

export default function InviteSheet({ ledgerId, onClose }: { ledgerId: string; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  async function issue() {
    setCopied(false);
    const { code, expiresAt } = await createInvite(ledgerId);
    setCode(code);
    setLeft(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)));
  }
  useEffect(() => { issue(); }, []);
  useEffect(() => {
    if (left <= 0) return;
    timer.current = window.setInterval(() => setLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [left > 0]);

  const mm = Math.floor(left / 60), ss = left % 60;
  const expired = code !== null && left <= 0;

  async function copy() {
    if (!code) return;
    try { await navigator.clipboard?.writeText(code); setCopied(true); } catch { /* noop */ }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-[15px] font-medium mb-1">멤버 초대</p>
        <p className="text-xs text-neutral-500 mb-4">10분 안에 상대가 이 코드로 참여를 요청할 수 있어요.</p>
        <div className="flex gap-2 items-stretch mb-3">
          <div className="flex-1 bg-[color:var(--bg-accent)] border border-dashed border-[color:var(--accent)] rounded-xl py-4 text-center">
            <span className="text-2xl font-medium tracking-widest text-[color:var(--accent)]">{code ?? "…"}</span>
          </div>
          <button aria-label="복사" onClick={copy}
            className="w-12 bg-[color:var(--bg-accent)] rounded-xl flex items-center justify-center text-[color:var(--accent)]">
            <i className={`ti ti-${copied ? "check" : "copy"} text-xl`} aria-hidden="true" />
          </button>
        </div>
        {!expired ? (
          <p className="text-xs text-neutral-500 text-center">{mm}:{ss < 10 ? "0" : ""}{ss} 후 만료</p>
        ) : (
          <button onClick={issue} className="w-full bg-[color:var(--accent)] text-white rounded-xl py-3 text-sm font-medium">새 코드 발급</button>
        )}
      </div>
    </div>
  );
}
