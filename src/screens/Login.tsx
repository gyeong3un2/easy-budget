import { useState } from "react";
import { useAuth } from "../lib/auth";

type Mode = "login" | "signup" | "reset" | "sent";

const INPUT = "w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none";
const PWWRAP = "flex items-center border border-neutral-200 rounded-xl px-3.5";
const PWINPUT = "flex-1 py-3 text-[15px] outline-none bg-transparent min-w-0";
const PRIMARY = "w-full bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium";

export default function Login() {
  const { signIn, signUp, signOut, sendReset, recovery, updatePassword, resendConfirmation } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setErr(""); setMsg(""); setBusy(true);
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const eye = (
    <button type="button" onClick={() => setShow((s) => !s)} aria-label="비밀번호 표시" className="pl-2">
      <i className={`ti ti-${show ? "eye-off" : "eye"} text-lg text-neutral-400`} aria-hidden="true" />
    </button>
  );
  const pwType = show ? "text" : "password";

  // 재설정 링크로 들어온 경우: 새 비밀번호 설정
  if (recovery) {
    const ok = pw.length >= 8 && pw === pw2;
    return (
      <div className="max-w-md mx-auto min-h-screen flex flex-col justify-center p-6">
        <p className="text-[22px] font-medium mb-1">새 비밀번호 설정</p>
        <p className="text-sm text-neutral-500 mb-6">새로 쓸 비밀번호를 입력하세요</p>
        <div className={`${PWWRAP} mb-2.5`}>
          <input className={PWINPUT} type={pwType} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="새 비밀번호 (8자 이상)" />
          {eye}
        </div>
        <div className={`${PWWRAP} mb-1.5`}>
          <input className={PWINPUT} type={pwType} value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="새 비밀번호 확인" />
          {pw2.length > 0 && (
            <i className={`ti ti-${pw === pw2 ? "check" : "x"} text-lg pl-2 ${pw === pw2 ? "text-green-600" : "text-red-400"}`} aria-hidden="true" />
          )}
        </div>
        {pw2.length > 0 && (
          <p className={`text-[11px] mb-3 ${pw === pw2 ? "text-green-600" : "text-red-500"}`}>
            {pw === pw2 ? "비밀번호가 일치해요" : "비밀번호가 일치하지 않아요"}
          </p>
        )}
        {err && <p className="text-xs text-red-500 mb-2">{err}</p>}
        {msg && <p className="text-xs text-green-600 mb-2">{msg}</p>}
        <button className={PRIMARY} disabled={!ok || busy} onClick={() => run(async () => { await updatePassword(pw); })}>
          비밀번호 변경
        </button>
      </div>
    );
  }

  if (mode === "sent") {
    return (
      <div className="max-w-md mx-auto min-h-screen flex flex-col justify-center p-6">
        <div className="w-14 h-14 rounded-2xl bg-[color:var(--bg-accent)] flex items-center justify-center mx-auto mb-4">
          <i className="ti ti-mail text-[28px] text-[color:var(--accent)]" aria-hidden="true" />
        </div>
        <p className="text-[20px] font-medium text-center mb-1.5">가입 확인 메일을 보냈어요</p>
        <p className="text-sm text-neutral-900 font-medium text-center">{email}</p>
        <p className="text-[13px] text-neutral-500 text-center leading-relaxed mt-2 mb-6">
          메일함에서 링크를 눌러 인증을 완료한 뒤<br />로그인해주세요.
        </p>
        <button className={PRIMARY} onClick={() => { setMode("login"); setErr(""); setMsg(""); }}>로그인하러 가기</button>
        {msg && <p className="text-xs text-green-600 text-center mt-3">{msg}</p>}
        {err && <p className="text-xs text-red-500 text-center mt-3">{err}</p>}
        <button className="text-xs text-neutral-500 mt-3.5 mx-auto"
          onClick={() => run(async () => { await resendConfirmation(email); setMsg("확인 메일을 다시 보냈어요."); })}>
          메일이 안 왔나요? 다시 보내기
        </button>
      </div>
    );
  }

  if (mode === "reset") {
    return (
      <div className="max-w-md mx-auto min-h-screen flex flex-col justify-center p-6">
        <p className="text-[18px] font-medium mb-1">비밀번호 재설정</p>
        <p className="text-sm text-neutral-500 mb-6">가입한 이메일로 재설정 링크를 보내드려요</p>
        <input className={`${INPUT} mb-3`} type="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일" />
        {err && <p className="text-xs text-red-500 mb-2">{err}</p>}
        {msg && <p className="text-xs text-green-600 mb-2">{msg}</p>}
        <button className={`${PRIMARY} mb-3`} disabled={busy || !email}
          onClick={() => run(async () => { await sendReset(email); setMsg("재설정 링크를 메일로 보냈어요. 메일함을 확인하세요."); })}>
          재설정 링크 받기
        </button>
        <button className="text-xs text-neutral-500" onClick={() => { setMode("login"); setErr(""); setMsg(""); }}>로그인으로 돌아가기</button>
      </div>
    );
  }

  const isSignup = mode === "signup";
  const canSubmit = !!email && pw.length >= 8 && (!isSignup || (pw === pw2 && !!name.trim()));

  async function submit() {
    if (isSignup) {
      await run(async () => {
        const loggedIn = await signUp(email, pw, name);
        if (loggedIn) await signOut(); // 인증 OFF로 자동 로그인돼도 로그인 화면으로 보냄
        setPw(""); setPw2(""); setMode("login");
        setMsg(loggedIn ? "가입됐어요. 로그인해주세요." : "가입됐어요. 인증 메일을 확인한 뒤 로그인해주세요.");
      });
    } else {
      await run(async () => { await signIn(email, pw); });
    }
  }

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col justify-center p-6">
      <p className="text-[22px] font-medium mb-1">가계부</p>
      <p className="text-sm text-neutral-500 mb-6">{isSignup ? "회원가입" : "이메일로 로그인해요"}</p>

      {isSignup && (
        <input className={`${INPUT} mb-2.5`} value={name} onChange={(e) => setName(e.target.value)} placeholder="이름 (표시 이름)" />
      )}

      <input className={`${INPUT} mb-2.5`} type="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일" />

      <div className={`${PWWRAP} ${isSignup ? "mb-2.5" : "mb-1.5"}`}>
        <input className={PWINPUT} type={pwType} value={pw} onChange={(e) => setPw(e.target.value)} placeholder={isSignup ? "비밀번호 (8자 이상)" : "비밀번호"} />
        {eye}
      </div>

      {isSignup ? (
        <>
          <div className={`${PWWRAP} mb-1.5`}>
            <input className={PWINPUT} type={pwType} value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="비밀번호 확인" />
            {pw2.length > 0 && (
              <i className={`ti ti-${pw === pw2 ? "check" : "x"} text-lg pl-2 ${pw === pw2 ? "text-green-600" : "text-red-400"}`} aria-hidden="true" />
            )}
          </div>
          {pw2.length > 0 && (
            <p className={`text-[11px] mb-3 ${pw === pw2 ? "text-green-600" : "text-red-500"}`}>
              {pw === pw2 ? "비밀번호가 일치해요" : "비밀번호가 일치하지 않아요"}
            </p>
          )}
          {pw2.length === 0 && <div className="mb-3" />}
          <div className="flex gap-1.5 bg-[#fef6e7] rounded-xl px-3 py-2.5 mb-4">
            <i className="ti ti-alert-triangle text-[#854f0b] text-[15px] shrink-0 mt-0.5" aria-hidden="true" />
            <span className="text-[11px] text-[#854f0b] leading-relaxed">다른 사이트에 쓰는 비밀번호는 재사용하지 마세요.</span>
          </div>
        </>
      ) : (
        <button className="text-xs text-[color:var(--accent)] text-right mb-4" onClick={() => { setMode("reset"); setErr(""); setMsg(""); }}>
          비밀번호를 잊으셨나요?
        </button>
      )}

      {err && <p className="text-xs text-red-500 mb-2">{err}</p>}
      {msg && <p className="text-xs text-green-600 mb-2">{msg}</p>}

      <button className={PRIMARY} disabled={busy || !canSubmit} onClick={submit}>
        {isSignup ? "가입하기" : "로그인"}
      </button>
      <button className="text-xs text-neutral-500 mt-3.5 mx-auto"
        onClick={() => { setMode(isSignup ? "login" : "signup"); setErr(""); setMsg(""); setPw(""); setPw2(""); setName(""); }}>
        {isSignup ? "이미 계정이 있나요? 로그인" : "처음이신가요? 회원가입"}
      </button>
    </div>
  );
}
