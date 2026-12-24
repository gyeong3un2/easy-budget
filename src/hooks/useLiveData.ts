import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { getCurrentLedgerId, setCurrentLedger, getLedger, ensureLedger, getMyProfile, getLedgerOrder, getCategoryOrder } from "../lib/api";
import { orderLedgers, orderCategories } from "../lib/ledgerPrefs";
import { uid as randomId } from "../lib/uid";
import { Ledger, Transaction, Card, Category, LedgerMember, JoinRequest, IncomeSource, Subscription, Installment, LedgerRole, Budget, BudgetConfig } from "../types";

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

// 현재 가계부 id (localStorage). ensureLedger는 앱 부팅 시 useLedgerGate가 1회만 실행하고,
// 화면은 그 이후에 뜬다. 그래서 여기선 재보장하지 않고 localStorage 값만 읽어 마운트마다의
// 중복 ensureLedger(→ ledgers/profiles) 호출을 없앤다. 전환은 ledgerchange 이벤트로 반영.
export function useCurrentLedgerId(): string | null {
  const [id, setId] = useState<string | null>(getCurrentLedgerId());
  useEffect(() => {
    const onChange = () => setId(getCurrentLedgerId());
    window.addEventListener("ledgerchange", onChange);
    return () => window.removeEventListener("ledgerchange", onChange);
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
      const { data, error } = await q;
      if (!alive) return;
      if (error) {
        // 같은 가계부에서 이미 읽어 둔 목록만 유지한다. 전환 직후라면 이전 가계부 목록을 비운다.
        setRows((tableCache.get(key) as T[]) ?? []);
        return;
      }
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
      ? supabase.channel(`${table}:${ledgerId}:${randomId()}`)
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

const ledgerCache = new Map<string, Ledger | undefined>();
export function useCurrentLedger(): Ledger | undefined {
  const id = useCurrentLedgerId();
  const [ledger, setLedger] = useState<Ledger | undefined>(() => (id ? ledgerCache.get(id) : undefined));
  useEffect(() => {
    if (!id) { setLedger(undefined); return; }
    let alive = true;
    const fetch = async () => { const l = await getLedger(id); if (!alive) return; ledgerCache.set(id, l); setLedger(l); };
    if (ledgerCache.has(id)) setLedger(ledgerCache.get(id));
    else fetch();
    window.addEventListener("datachange", fetch);
    return () => { alive = false; window.removeEventListener("datachange", fetch); };
  }, [id]);
  return ledger;
}

let ledgersCache: Ledger[] | undefined;
export function useLedgers(): Ledger[] {
  const [raw, setRaw] = useState<Ledger[]>(() => ledgersCache ?? []);
  const [order, setOrder] = useState<string[]>(() => getLedgerOrder());
  useEffect(() => {
    let alive = true;
    const fetchRows = async () => {
      const { data } = await supabase.from("ledgers").select("*").order("createdAt");
      if (!alive) return;
      const arr = (data as Ledger[]) ?? [];
      ledgersCache = arr;
      setRaw(arr);
    };
    if (ledgersCache) setRaw(ledgersCache);
    else fetchRows();
    // 캐시 유지. datachange·새로고침 시 refetch, ledgerorder 시 순서만 갱신(네트워크 없음).
    const onOrder = () => setOrder(getLedgerOrder());
    window.addEventListener("datachange", fetchRows);
    window.addEventListener("ledgerorder", onOrder);
    return () => {
      alive = false;
      window.removeEventListener("datachange", fetchRows);
      window.removeEventListener("ledgerorder", onOrder);
    };
  }, []);
  return useMemo(() => orderLedgers(raw, order), [raw, order]);
}

// 전환 시트용: 가계부별 멤버 수 / 내 역할·별명 / 대기중 참여요청 수.
// ledger_members·join_requests는 RLS로 내가 접근 가능한 범위만 반환된다.
const ledgerMetaCache = new Map<string, Record<string, LedgerMeta>>();
export function useLedgerMeta(): Record<string, LedgerMeta> {
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  const [meta, setMeta] = useState<Record<string, LedgerMeta>>({});
  useEffect(() => {
    if (!uid) return;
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
      if (!alive) return;
      ledgerMetaCache.set(uid, m);
      setMeta(m);
    };
    // 캐시 히트면 즉시 반영, 미스면 fetch. datachange·새로고침 버튼 시에만 refetch. (focus refetch 제거)
    const cached = ledgerMetaCache.get(uid);
    if (cached) setMeta(cached);
    else fetchMeta();
    window.addEventListener("datachange", fetchMeta);
    return () => { alive = false; window.removeEventListener("datachange", fetchMeta); };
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
  const raw = useTable<Category>("categories", id, "name");
  const [order, setOrder] = useState<string[]>(() => (id ? getCategoryOrder(id) : []));
  useEffect(() => {
    setOrder(id ? getCategoryOrder(id) : []);
    const on = () => setOrder(id ? getCategoryOrder(id) : []);
    window.addEventListener("categoryorder", on);
    return () => window.removeEventListener("categoryorder", on);
  }, [id]);
  return useMemo(() => orderCategories(raw, order), [raw, order]);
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
// 현재 가계부에서 내가 방장(owner)인지. 가계부 정보(카테고리·카드·고정지출 등) 수정 권한 판별용.
export function useIsOwner(): boolean {
  return useMyMembership()?.role === "owner";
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
    const ch = supabase.channel(`jr:${id}:${randomId()}`)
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
      ch = supabase.channel(`myjr:${randomId()}`)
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
export function useInstallments() {
  const id = useCurrentLedgerId();
  return useTable<Installment>("installments", id);
}
export function useBudgets() {
  const id = useCurrentLedgerId();
  return useTable<Budget>("budgets", id, "effectiveFrom");
}
export function useBudgetConfig(): BudgetConfig {
  const id = useCurrentLedgerId();
  const rows = useTable<BudgetConfig>("budgetConfig", id);
  return rows[0] ?? { enabled: false, warnPct: 80 };
}
