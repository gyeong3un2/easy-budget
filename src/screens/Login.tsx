import { useState } from "react";
import { useAuth } from "../lib/auth";

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(""); setBusy(true);
    try {
      if (mode === "login") await signIn(username, password);
      else await signUp(username, password);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col justify-center p-6">
      <p className="text-2xl font-medium mb-1">가계부</p>
      <p className="text-sm text-neutral-500 mb-6">{mode === "login" ? "로그인" : "회원가입"}</p>
      <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="아이디"
        autoCapitalize="none" className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />
      <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="비밀번호"
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />
      {err && <p className="text-xs text-red-500 mb-2">{err}</p>}
      <button onClick={submit} disabled={busy || !username || !password}
        className="w-full bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium mb-3">
        {mode === "login" ? "로그인" : "가입하기"}
      </button>
      <button onClick={() => { setMode(mode === "login" ? "signup" : "login"); setErr(""); }}
        className="text-xs text-neutral-500">
        {mode === "login" ? "계정이 없나요? 회원가입" : "이미 계정이 있나요? 로그인"}
      </button>
    </div>
  );
}
