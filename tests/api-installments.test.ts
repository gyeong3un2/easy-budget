import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

// 메모리 테이블로 supabase를 흉내 낸다. fail(op, table)이 true면 응답 유실(처리 후 오류) 또는 조회 실패.
const h = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const db: Record<string, Row[]> = {};
  const state = { fail: (_op: string, _t: string) => false, rpc: [] as unknown[][], rpcError: null as unknown };
  class Q {
    op = "select"; rows: Row[] = []; f: ((r: Row) => boolean)[] = []; one = false;
    constructor(private t: string) { db[t] ??= []; }
    select() { return this; } order() { return this; }
    insert(r: Row | Row[]) { this.op = "insert"; this.rows = [r].flat(); return this; }
    update(r: Row) { this.op = "update"; this.rows = [r]; return this; }
    delete() { this.op = "delete"; return this; }
    eq(c: string, v: unknown) { this.f.push((r) => r[c] === v); return this; }
    not(c: string) { this.f.push((r) => r[c] != null); return this; }
    maybeSingle() { this.one = true; return this; }
    run() {
      const hit = db[this.t].filter((r) => this.f.every((g) => g(r)));
      if (this.op === "insert") {
        if (this.rows.some((r) => r.id && db[this.t].some((x) => x.id === r.id))) return { data: null, error: { code: "23505", message: "dup" } };
        db[this.t].push(...this.rows);
      }
      if (this.op === "delete" && !state.fail("delete", this.t)) db[this.t] = db[this.t].filter((r) => !hit.includes(r));
      if (state.fail(this.op, this.t)) return { data: null, error: { code: "", message: "fetch failed" } };
      return { data: this.one ? hit[0] ?? null : hit, error: null };
    }
    then(ok: (v: unknown) => unknown, no: (e: unknown) => unknown) { return Promise.resolve(this.run()).then(ok, no); }
  }
  return { db, state, supabase: {
    from: (t: string) => new Q(t),
    rpc: async (...a: unknown[]) => { state.rpc.push(a); return { error: state.rpcError }; },
    auth: { getUser: async () => ({ data: { user: { id: "U" } } }) },
  } };
});
vi.mock("../src/lib/supabase", () => ({ supabase: h.supabase }));

import { catchUpInstallments, deleteInstallmentWithRecords, deleteTransaction, registerInstallment, stopInstallment } from "../src/lib/api";
import { useInstallments } from "../src/hooks/useLiveData";

const form = { id: "I1", ledgerId: "L1", name: "TV", total: 90000, months: 3, startDate: "2026-11-10", category: "가전" };
beforeEach(() => {
  for (const k of Object.keys(h.db)) delete h.db[k];
  h.state.fail = () => false; h.state.rpc = []; h.state.rpcError = null;
  localStorage.setItem("sb.currentLedgerId", "L1");
  vi.useFakeTimers({ now: new Date(2026, 11, 24), toFake: ["Date"] });
});
afterEach(() => { vi.useRealTimers(); });

describe("registerInstallment", () => {
  test("응답 유실 후 같은 id로 재시도하면 원본 1건, 회차 중복 없음", async () => {
    let n = 0;
    h.state.fail = (op, t) => op === "insert" && t === "installments" && n++ === 0;
    await expect(registerInstallment(form)).rejects.toBeTruthy();
    await registerInstallment(form);
    expect(h.db.installments).toHaveLength(1);
    expect(h.db.transactions.map((t) => t.installmentSeq)).toEqual([1, 2]);
  });
  test("첫 결제일이 미래여도 등록 직후 목록 훅에 보인다", async () => {
    const { result } = renderHook(() => useInstallments());
    expect(result.current).toEqual([]);
    await registerInstallment({ ...form, startDate: "2027-03-01" });
    await waitFor(() => expect(result.current).toHaveLength(1));
    expect(h.db.transactions).toHaveLength(0);
  });
});

test("기록 조회에 실패하면 보충을 중단한다(중복 생성 방지)", async () => {
  await registerInstallment(form);
  h.state.fail = (op, t) => op === "select" && t === "transactions";
  await expect(catchUpInstallments("L1")).rejects.toBeTruthy();
  expect(h.db.transactions).toHaveLength(2);
});

describe("삭제 실패는 오류로 알린다", () => {
  test("일반 거래", async () => {
    h.state.fail = (op) => op === "delete";
    await expect(deleteTransaction("T1")).rejects.toBeTruthy();
  });
  test("앞으로만 중단은 DB 함수 1회로 처리하고 오류를 던진다", async () => {
    h.state.rpcError = { message: "x" };
    await expect(stopInstallment("I1", "2027-01-01", { count: 2, sum: 20000 })).rejects.toBeTruthy();
    expect(h.state.rpc).toEqual([["stop_installment", { p_id: "I1", p_from: "2027-01-01", p_expected_count: 2, p_expected_sum: 20000 }]]);
  });
  test("전부 삭제는 DB 함수 1회로 처리하고 오류를 던진다", async () => {
    h.state.rpcError = { message: "installment_changed" };
    await expect(deleteInstallmentWithRecords("I1", { count: 2, sum: 60000 })).rejects.toBeTruthy();
    expect(h.state.rpc).toEqual([["delete_installment_with_records", { p_id: "I1", p_expected_count: 2, p_expected_sum: 60000 }]]);
  });
});
