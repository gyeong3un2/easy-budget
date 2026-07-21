import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { resetLedgerCache } from "./api";

const SYNTH_DOMAIN = "simple-budget.local";
const emailFor = (username: string) => `${username.trim().toLowerCase()}@${SYNTH_DOMAIN}`;

type AuthValue = {
  session: Session | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthValue>(null as unknown as AuthValue);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signIn(username: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: emailFor(username), password });
    if (error) throw new Error("아이디 또는 비밀번호가 올바르지 않아요.");
  }

  async function signUp(username: string, password: string) {
    const { data, error } = await supabase.auth.signUp({ email: emailFor(username), password });
    if (error) throw new Error(error.message.includes("registered") ? "이미 있는 아이디예요." : "가입에 실패했어요.");
    const uid = data.user?.id;
    if (uid) {
      const { error: pErr } = await supabase.from("profiles").insert({ id: uid, username: username.trim() });
      if (pErr) throw new Error("이미 있는 아이디예요.");
    }
  }

  async function signOut() {
    resetLedgerCache();
    await supabase.auth.signOut({ scope: "local" });
    setSession(null);
  }

  return <Ctx.Provider value={{ session, loading, signIn, signUp, signOut }}>{children}</Ctx.Provider>;
}
