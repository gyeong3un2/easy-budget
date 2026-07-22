import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { getCurrentLedgerId, setCurrentLedger, getLedger, ensureLedger, getMyProfile } from "../lib/api";
import { Ledger, Transaction, Card, Category, LedgerMember, JoinRequest, IncomeSource, Subscription, LedgerRole } from "../types";

export type LedgerMeta = { count: number; myRole?: LedgerRole; myNickname?: string; pending: number };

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

// 마운트마다 재요청하지 않도록 테이블 결과를 모듈 레벨에서 캐시(세션 유지).
// 키: 테이블·가계부·정렬 조합. 무효화는 변경(datachange, touch/새로고침 버튼)에서만.
const tableCache = new Map<string, unknown[]>();

// 특정 테이블을 현재 가계부로 필터링해 읽는 범용 훅.
// 첫 진입만 fetch하고 이후 재마운트는 캐시에서 즉시 반환. 내 변경(datachange) 시 refetch.
// realtime=true 이면 websocket으로 상대 변경도 즉시 반영. (화면 복귀 자동 refetch는 제거)
function useTable<T>(table: string, ledgerId: string | null, orderCol?: string, orderAsc = true, realtime = false): T[] {
  const key = `${table}:${ledgerId ?? ""}:${orderCol ?? ""}:${orderAsc}`;
  const [rows, setRows] = useState<T[]>(() => (tableCache.get(key) as T[]) ?? []);
  useEffect(() => {
    if (!ledgerId) { setRows([]); return; }
    let alive = true;
    const fetchRows = async () => {
      let q = supabase.from(table).select("*").eq("ledgerId", ledgerId);
      if (orderCol) q = q.order(orderCol, { ascending: orderAsc });
      const { data } = await q;
      if (!alive) return;
      const arr = (data as T[]) ?? [];
      tableCache.set(key, arr);
      setRows(arr);
    };
    // 캐시 히트면 즉시 반영하고 재요청 생략, 미스면 fetch.
    const cached = tableCache.get(key) as T[] | undefined;
    if (cached) setRows(cached);
    else fetchRows();
    // 채널 이름은 구독마다 고유해야 함(같은 테이블을 여러 컴포넌트가 구독하면 이름 충돌로 크래시)
    const ch = realtime
      ? supabase.channel(`${table}:${ledgerId}:${crypto.randomUUID()}`)
          .on("postgres_changes", { event: "*", schema: "public", table, filter: `ledgerId=eq.${ledgerId}` }, fetchRows)
          .subscribe()
      : null;
    window.addEventListener("datachange", fetchRows);
    return () => {
      alive = false;
      if (ch) supabase.removeChannel(ch);
      window.removeEventListener("datachange", fetchRows);
    };
  }, [table, ledgerId, orderCol, orderAsc, realtime, key]);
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
    // 가계부 목록 변경은 드물고 내 작업은 datachange로 즉시 반영되므로 realtime 채널 없이 refetch만
    const onFocus = () => { if (document.visibilityState === "visible") fetchRows(); };
    window.addEventListener("datachange", fetchRows);
    document.addEventListener("visibilitychange", onFocus);
    return () => { alive = false; window.removeEventListener("datachange", fetchRows); document.removeEventListener("visibilitychange", onFocus); };
  }, []);
  return rows;
}

// 전환 시트용: 가계부별 멤버 수 / 내 역할·별명 / 대기중 참여요청 수.
// ledger_members·join_requests는 RLS로 내가 접근 가능한 범위만 반환된다.
export function useLedgerMeta(): Record<string, LedgerMeta> {
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  const [meta, setMeta] = useState<Record<string, LedgerMeta>>({});
  useEffect(() => {
    let alive = true;
    const fetchMeta = async () => {
      const [mres, jres] = await Promise.all([
        supabase.from("ledger_members").select("*"),
        supabase.from("join_requests").select("ledgerId").eq("status", "pending"),
      ]);
      const m: Record<string, LedgerMeta> = {};
      for (const r of (mres.data as LedgerMember[]) ?? []) {
        const e = (m[r.ledgerId] ??= { count: 0, pending: 0 });
        e.count++;
        if (r.userId === uid) { e.myRole = r.role; e.myNickname = r.nickname; }
      }
      for (const r of (jres.data as { ledgerId: string }[]) ?? []) {
        const e = (m[r.ledgerId] ??= { count: 0, pending: 0 });
        e.pending++;
      }
      if (alive) setMeta(m);
    };
    fetchMeta();
    // 전환 시트는 열 때마다 새로 마운트되어 fetch 되므로 realtime 채널 없이 datachange/포커스 refetch만
    const onFocus = () => { if (document.visibilityState === "visible") fetchMeta(); };
    window.addEventListener("datachange", fetchMeta);
    document.addEventListener("visibilitychange", onFocus);
    return () => { alive = false; window.removeEventListener("datachange", fetchMeta); document.removeEventListener("visibilitychange", onFocus); };
  }, [uid]);
  return meta;
}

export function useTransactions() {
  const id = useCurrentLedgerId();
  // 공유 가계부에서 상대가 입력한 지출을 즉시 반영해야 하므로 유일하게 realtime 유지
  return useTable<Transaction>("transactions", id, "date", false, true);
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
export function useSubscriptions() {
  const id = useCurrentLedgerId();
  return useTable<Subscription>("subscriptions", id);
}
