import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { resetLedgerCache } from "./api";

// 이메일 확인/재설정 링크가 돌아올 주소 (로컬 "/", 배포 "/simple-budget/")
const redirectUrl = `${window.location.origin}${import.meta.env.BASE_URL}`;

// 마지막으로 로그인했던 계정 id (기기-로컬). 세션의 계정이 바뀌면 이전 계정의
// 가계부 로컬 선택을 비워 다른 계정으로 새지 않게 한다 (로그아웃 없이 바로 전환 포함).
const LAST_UID_KEY = "sb.lastUserId";
function syncAccount(session: Session | null) {
  const uid = session?.user?.id ?? null;
  const prev = localStorage.getItem(LAST_UID_KEY);
  if (prev && prev !== uid) resetLedgerCache(); // 계정이 실제로 바뀐 경우에만 초기화
  if (uid) localStorage.setItem(LAST_UID_KEY, uid);
  else localStorage.removeItem(LAST_UID_KEY);
}

type AuthValue = {
  session: Session | null;
  loading: boolean;
  recovery: boolean; // 재설정 링크로 들어와 새 비밀번호를 정해야 하는 상태
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<boolean>; // true = 즉시 로그인됨(이메일확인 OFF)
  signOut: () => Promise<void>;
  sendReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
};

const Ctx = createContext<AuthValue>(null as unknown as AuthValue);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { syncAccount(data.session); setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      syncAccount(s); // 계정이 바뀌면 이전 계정의 가계부 로컬 선택 제거
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      if (error.message.toLowerCase().includes("not confirmed"))
        throw new Error("이메일 인증을 먼저 완료해주세요. 메일함을 확인하세요.");
      throw new Error("이메일 또는 비밀번호가 올바르지 않아요.");
    }
  }

  async function signUp(email: string, password: string, name: string): Promise<boolean> {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { emailRedirectTo: redirectUrl, data: { name: name.trim() } },
    });
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("registered") || m.includes("already")) throw new Error("이미 가입된 이메일이에요.");
      if (m.includes("invalid") && m.includes("email")) throw new Error("이메일 형식이 올바르지 않아요.");
      if (m.includes("password")) throw new Error("비밀번호가 조건에 맞지 않아요 (8자 이상).");
      throw new Error("가입에 실패했어요. 잠시 후 다시 시도해주세요.");
    }
    return !!data.session;
  }

  async function signOut() {
    resetLedgerCache();
    await supabase.auth.signOut({ scope: "local" });
    setSession(null);
  }

  async function sendReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl });
    if (error) throw new Error("메일 전송에 실패했어요. 이메일을 확인해주세요.");
  }

  async function updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error("비밀번호 변경에 실패했어요.");
    setRecovery(false);
  }

  return (
    <Ctx.Provider value={{ session, loading, recovery, signIn, signUp, signOut, sendReset, updatePassword }}>
      {children}
    </Ctx.Provider>
  );
}
