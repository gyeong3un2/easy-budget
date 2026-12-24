import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

// 메모리 테이블로 supabase를 흉내 낸다. fail(op, table)이 true면 응답 유실(처리 후 오류) 또는 조회 실패.
const h = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const db: Record<string, Row[]> = {};
  const state = { fail: (_op: string, _t: string) => false, rpc: [] as unknown[][], rpcError: null as unknown, deny: false };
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
      const failed = state.fail(this.op, this.t); // 요청 1회당 1번만 판정
      const found = db[this.t].filter((r) => this.f.every((g) => g(r)));
      // deny: RLS 거부 흉내. 수정·삭제가 오류 없이 0건이 된다.
      const hit = state.deny && this.op !== "select" ? [] : found;
      if (this.op === "update") hit.forEach((r) => Object.assign(r, this.rows[0]));
      if (this.op === "insert") {
        if (this.rows.some((r) => r.id && db[this.t].some((x) => x.id === r.id))) return { data: null, error: { code: "23505", message: "dup" } };
        db[this.t].push(...this.rows.map((r) => ({ ...r })));
      }
      if (this.op === "delete" && !failed) db[this.t] = db[this.t].filter((r) => !hit.includes(r));
      if (failed) return { data: null, error: { code: "", message: "fetch failed" } };
      return { data: this.one ? hit[0] ?? null : hit, error: null };
    }
    then(ok: (v: unknown) => unknown, no: (e: unknown) => unknown) { return Promise.resolve(this.run()).then(ok, no); }
  }
  return { db, state, supabase: {
    from: (t: string) => new Q(t),
    rpc: async (...a: unknown[]) => { state.rpc.push(a);
      if (!state.rpcError && a[0] === "delete_installment_with_records") {
        const id = (a[1] as { p_id: string }).p_id;
        db.transactions = (db.transactions ?? []).filter((r) => r.installmentId !== id);
        db.installments = db.installments.filter((r) => r.id !== id);
      }
      return { error: state.rpcError }; },
    auth: { getUser: async () => ({ data: { user: { id: "U" } } }) },
    channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; },
    removeChannel: () => {},
  } };
});
vi.mock("../src/lib/supabase", () => ({ supabase: h.supabase }));

import { addTransaction, updateTransaction, catchUpInstallments, deleteInstallmentWithRecords, deleteTransaction, registerInstallment, stopInstallment } from "../src/lib/api";
import { useCards, useCategories, useInstallments, useSubscriptions, useTransactions } from "../src/hooks/useLiveData";

const form = { id: "I1", ledgerId: "L1", name: "TV", total: 90000, months: 3, startDate: "2026-11-10", category: "가전" };
beforeEach(() => {
  for (const k of Object.keys(h.db)) delete h.db[k];
  h.state.fail = () => false; h.state.rpc = []; h.state.rpcError = null; h.state.deny = false;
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

const tx = { id: "I1", ledgerId: "L1", kind: "expense" as const, amount: 90000, description: "TV", category: "가전", rawText: "", date: "2026-12-24", participantMemberIds: [] };
const loseOnce = (op: string, table: string) => {
  let n = 0;
  h.state.fail = (o, t) => o === op && t === table && n++ === 0;
};

describe("일반 결제 저장", () => {
  test("응답 유실 후 같은 id로 재시도하면 1건이고 고친 내용이 반영된다", async () => {
    loseOnce("insert", "transactions");
    await expect(addTransaction(tx)).rejects.toBeTruthy();
    await addTransaction({ ...tx, amount: 80000 });
    expect(h.db.transactions).toHaveLength(1);
    expect(h.db.transactions[0].amount).toBe(80000);
  });
  test("권한 거부(0건)는 수정·삭제 모두 오류로 알린다", async () => {
    await addTransaction(tx);
    h.state.deny = true;
    await expect(updateTransaction("I1", { amount: 1 })).rejects.toThrow(/권한/);
    await expect(deleteTransaction("I1")).rejects.toThrow(/권한/);
    expect(h.db.transactions[0].amount).toBe(90000);
  });
  test("이미 지워진 거래의 삭제 재시도는 성공으로 본다", async () => {
    h.db.transactions = [];
    await expect(deleteTransaction("없음")).resolves.toBeUndefined();
  });
});

describe("응답 유실 뒤 일반/할부를 바꿔 재저장", () => {
  const other = { ...tx, id: "OTHER" };
  const form2 = { ...form, id: "I2" };
  beforeEach(async () => { await addTransaction(other); await registerInstallment(form2); });
  const mine = () => ({
    tx: h.db.transactions.filter((t) => t.id === "I1").length,
    inst: h.db.installments.filter((i) => i.id === "I1").length,
    seqs: h.db.transactions.filter((t) => t.installmentId === "I1").length,
  });
  afterEach(() => { // 이번 등록 외의 기록은 그대로
    expect(h.db.transactions.filter((t) => t.id === "OTHER")).toHaveLength(1);
    expect(h.db.transactions.filter((t) => t.installmentId === "I2")).toHaveLength(2);
    expect(h.db.installments.filter((i) => i.id === "I2")).toHaveLength(1);
  });

  test("일반 → 할부: 할부만 남는다", async () => {
    loseOnce("insert", "transactions");
    await expect(addTransaction(tx)).rejects.toBeTruthy();
    await registerInstallment(form);
    expect(mine()).toEqual({ tx: 0, inst: 1, seqs: 2 });
  });
  test("할부 → 일반: 일반만 남는다", async () => {
    loseOnce("insert", "transactions"); // 원본은 저장, 회차 응답 유실
    await expect(registerInstallment(form)).rejects.toBeTruthy();
    await addTransaction(tx);
    expect(mine()).toEqual({ tx: 1, inst: 0, seqs: 0 });
  });
  test("일반 → 할부 → 일반: 마지막 종류만 남는다", async () => {
    loseOnce("insert", "transactions");
    await expect(addTransaction(tx)).rejects.toBeTruthy();
    loseOnce("insert", "installments");
    await expect(registerInstallment(form)).rejects.toBeTruthy();
    await addTransaction(tx);
    expect(mine()).toEqual({ tx: 1, inst: 0, seqs: 0 });
  });
  test("앞선 시도가 서버에 닿지 않았어도 바꿔 저장할 수 있다", async () => {
    loseOnce("insert", "installments");
    await expect(registerInstallment(form)).rejects.toBeTruthy();
    h.db.installments = h.db.installments.filter((i) => i.id !== "I1");
    await addTransaction(tx);
    expect(mine()).toEqual({ tx: 1, inst: 0, seqs: 0 });
  });
  test("정리 실패(일반 삭제): 알리고 새로 저장하지 않으며, 재시도하면 1건", async () => {
    loseOnce("insert", "transactions");
    await expect(addTransaction(tx)).rejects.toBeTruthy();
    loseOnce("delete", "transactions");
    await expect(registerInstallment(form)).rejects.toBeTruthy();
    expect(mine()).toEqual({ tx: 1, inst: 0, seqs: 0 });
    await registerInstallment(form);
    expect(mine()).toEqual({ tx: 0, inst: 1, seqs: 2 });
  });
  test("정리 실패(할부 삭제): 알리고 새로 저장하지 않으며, 재시도하면 1건", async () => {
    loseOnce("insert", "installments");
    await expect(registerInstallment(form)).rejects.toBeTruthy();
    h.state.rpcError = { message: "x" };
    await expect(addTransaction(tx)).rejects.toBeTruthy();
    expect(mine()).toMatchObject({ tx: 0, inst: 1 });
    h.state.rpcError = null;
    await addTransaction(tx);
    expect(mine()).toEqual({ tx: 1, inst: 0, seqs: 0 });
  });
  test("정리 뒤 새 저장이 실패해도 재시도하면 1건", async () => {
    loseOnce("insert", "transactions");
    await expect(addTransaction(tx)).rejects.toBeTruthy();
    loseOnce("insert", "installments");
    await expect(registerInstallment(form)).rejects.toBeTruthy();
    expect(mine().tx).toBe(0);
    await registerInstallment(form);
    expect(mine()).toEqual({ tx: 0, inst: 1, seqs: 2 });
  });
});

describe("목록 조회 실패", () => {
  test.each([
    ["transactions", useTransactions], ["installments", useInstallments], ["cards", useCards],
    ["categories", useCategories], ["subscriptions", useSubscriptions],
  ] as [string, () => { id?: string }[]][])("%s: 같은 가계부 재조회면 유지, 가계부 전환이면 비운다", async (table, hook) => {
    const [a, b] = [`${table}-A`, `${table}-B`]; // 모듈 캐시와 겹치지 않는 가계부
    h.db[table] = [{ id: "r1", ledgerId: a }];
    localStorage.setItem("sb.currentLedgerId", a);
    const { result } = renderHook(hook);
    await waitFor(() => expect(result.current).toHaveLength(1));
    h.state.fail = () => true;
    await act(async () => { window.dispatchEvent(new Event("datachange")); });
    expect(result.current).toHaveLength(1);
    localStorage.setItem("sb.currentLedgerId", b);
    await act(async () => { window.dispatchEvent(new Event("ledgerchange")); });
    await waitFor(() => expect(result.current).toEqual([]));
    localStorage.setItem("sb.currentLedgerId", a);
    await act(async () => { window.dispatchEvent(new Event("ledgerchange")); });
    expect(result.current).toHaveLength(1);
  });
});
