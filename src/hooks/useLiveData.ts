import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { getCurrentLedgerId, setCurrentLedger, getLedger, ensureLedger, getMyProfile } from "../lib/api";
import { Ledger, Transaction, Card, Category, LedgerMember, JoinRequest, IncomeSource } from "../types";

// App 게이팅용: 가계부 해석 완료 여부(ready)와 현재 가계부 id. 로그인 유저가 바뀌면 재해석.
export function useLedgerGate(userId: string | undefined): { ready: boolean; id: string | null } {
  const [ready, setReady] = useState(false);
  const [id, setId] = useState<string | null>(getCurrentLedgerId());
  useEffect(() => {
    if (!userId) { setReady(false); return; }
    let alive = true;
    setReady(false);
    ensureLedger().then((lid) => { if (alive) { setId(lid); setReady(true); } });
    const onChange = () => { if (alive) setId(getCurrentLedgerId()); };
    window.addEventListener("ledgerchange", onChange);
    return () => { alive = false; window.removeEventListener("ledgerchange", onChange); };
  }, [userId]);
  return { ready, id };
}

// 현재 가계부 id (localStorage). 로그인 후 최초 진입 시 ensureLedger로 보장.
export function useCurrentLedgerId(): string | null {
  const [id, setId] = useState<string | null>(getCurrentLedgerId());
  useEffect(() => {
    let alive = true;
    ensureLedger().then((lid) => { if (alive) setId(lid); });
    const onChange = () => setId(getCurrentLedgerId());
    window.addEventListener("ledgerchange", onChange);
    return () => { alive = false; window.removeEventListener("ledgerchange", onChange); };
  }, []);
  return id;
}

// 특정 테이블을 현재 가계부로 필터링해 구독하는 범용 훅
function useTable<T>(table: string, ledgerId: string | null, orderCol?: string, orderAsc = true): T[] {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    if (!ledgerId) { setRows([]); return; }
    let alive = true;
    const fetchRows = async () => {
      let q = supabase.from(table).select("*").eq("ledgerId", ledgerId);
      if (orderCol) q = q.order(orderCol, { ascending: orderAsc });
      const { data } = await q;
      if (alive) setRows((data as T[]) ?? []);
    };
    fetchRows();
    // 채널 이름은 구독마다 고유해야 함(같은 테이블을 여러 컴포넌트가 구독하면 이름 충돌로 크래시)
    const ch = supabase.channel(`${table}:${ledgerId}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table, filter: `ledgerId=eq.${ledgerId}` }, fetchRows)
      .subscribe();
    const onFocus = () => { if (document.visibilityState === "visible") fetchRows(); };
    window.addEventListener("datachange", fetchRows);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      alive = false;
      supabase.removeChannel(ch);
      window.removeEventListener("datachange", fetchRows);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [table, ledgerId, orderCol, orderAsc]);
  return rows;
}

export function useCurrentLedger(): Ledger | undefined {
  const id = useCurrentLedgerId();
  const [ledger, setLedger] = useState<Ledger | undefined>();
  useEffect(() => {
    if (!id) { setLedger(undefined); return; }
    let alive = true;
    getLedger(id).then((l) => { if (alive) setLedger(l); });
    return () => { alive = false; };
  }, [id]);
  return ledger;
}

export function useLedgers(): Ledger[] {
  const [rows, setRows] = useState<Ledger[]>([]);
  useEffect(() => {
    let alive = true;
    const fetchRows = async () => {
      const { data } = await supabase.from("ledgers").select("*").order("createdAt");
      if (alive) setRows((data as Ledger[]) ?? []);
    };
    fetchRows();
    const ch = supabase.channel(`ledgers:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "ledgers" }, fetchRows)
      .subscribe();
    window.addEventListener("datachange", fetchRows);
    return () => { alive = false; supabase.removeChannel(ch); window.removeEventListener("datachange", fetchRows); };
  }, []);
  return rows;
}

export function useTransactions() {
  const id = useCurrentLedgerId();
  return useTable<Transaction>("transactions", id, "date", false);
}
export function useCards() {
  const id = useCurrentLedgerId();
  return useTable<Card>("cards", id);
}
export function useCategories() {
  const id = useCurrentLedgerId();
  return useTable<Category>("categories", id, "name");
}
export function useMembers() {           // 계정 멤버 (ledger_members)
  const id = useCurrentLedgerId();
  return useTable<LedgerMember>("ledger_members", id, "createdAt");
}
export function useMyMembership(): LedgerMember | undefined {
  const members = useMembers();
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  return members.find((m) => m.userId === uid);
}
export function usePendingRequests(): JoinRequest[] {
  const id = useCurrentLedgerId();
  const [rows, setRows] = useState<JoinRequest[]>([]);
  useEffect(() => {
    if (!id) { setRows([]); return; }
    let a = true;
    const f = async () => {
      const { data } = await supabase.from("join_requests").select("*").eq("ledgerId", id).eq("status", "pending").order("createdAt");
      if (a) setRows((data as JoinRequest[]) ?? []);
    };
    f();
    const ch = supabase.channel(`jr:${id}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "join_requests", filter: `ledgerId=eq.${id}` }, f)
      .subscribe();
    window.addEventListener("datachange", f);
    return () => { a = false; supabase.removeChannel(ch); window.removeEventListener("datachange", f); };
  }, [id]);
  return rows;
}
// 내 참여 요청이 수락되면 그 가계부로 목록 갱신 + 전환 (요청자 쪽 실시간 반영)
export function useApprovedJoinRedirect() {
  useEffect(() => {
    let ch: ReturnType<typeof supabase.channel> | null = null;
    supabase.auth.getUser().then(({ data }) => {
      const uid = data.user?.id;
      if (!uid) return;
      ch = supabase.channel(`myjr:${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "join_requests", filter: `userId=eq.${uid}` },
          (payload) => {
            const n = payload.new as { status?: string; ledgerId?: string };
            if (n?.status === "approved" && n.ledgerId) {
              setCurrentLedger(n.ledgerId);
              window.dispatchEvent(new Event("datachange"));
              window.dispatchEvent(new Event("ledgerchange"));
            }
          })
        .subscribe();
    });
    return () => { if (ch) supabase.removeChannel(ch); };
  }, []);
}
export function useMyProfile() {
  const [p, setP] = useState<{ id: string; name: string | null; email: string | null }>({ id: "", name: null, email: null });
  useEffect(() => { let a = true; getMyProfile().then((v) => { if (a) setP(v); }); return () => { a = false; }; }, []);
  return p;
}
export function useIncomeSources() {
  const id = useCurrentLedgerId();
  return useTable<IncomeSource>("incomeSources", id);
}
