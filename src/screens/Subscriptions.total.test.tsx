import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Installment, Subscription, Transaction } from "../types";
import Subscriptions from "./Subscriptions";

const data = vi.hoisted(() => ({ subs: [] as unknown[], insts: [] as unknown[], txs: [] as unknown[] }));
vi.mock("../hooks/useLiveData", () => ({
  useSubscriptions: () => data.subs, useInstallments: () => data.insts, useTransactions: () => data.txs,
  useCurrentLedgerId: () => "L1", useCards: () => [], useCategories: () => [], useIsOwner: () => true,
}));
// 화면을 그리기만 하므로 실제 api(Supabase 클라이언트)는 불러오지 않는다.
vi.mock("../lib/api", () => ({}));

const sub = (id: string, amount: number): Subscription =>
  ({ id, ledgerId: "L1", name: id, amount, intervalMonths: 1, startDate: "2026-01-05" });
const inst = (id: string, monthlyAmount: number, p: Partial<Installment> = {}): Installment =>
  ({ id, ledgerId: "L1", name: id, monthlyAmount, months: 6, startDate: "2026-10-10", category: "가전", ...p });

function show(subs: Subscription[], insts: Installment[], txs: Partial<Transaction>[] = []) {
  Object.assign(data, { subs, insts, txs });
  render(<MemoryRouter><Subscriptions /></MemoryRouter>);
}
const total = () => screen.getByText("이번 달 고정 지출").nextElementSibling;
const detail = () => total()!.nextElementSibling;
const instHeader = () => screen.getByText(/^할부( · \d+건)?$/);

beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 24), toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

describe("이번 달 고정 지출 합계", () => {
  test("구독만 있음", () => {
    show([sub("넷플릭스", 17000), sub("월세", 500000)], []);
    expect(total()).toHaveTextContent(/^517,000원$/);
    expect(detail()).toHaveTextContent(/^구독 517,000원 · 할부 0원$/);
  });
  test("할부만 있음: 구독 0원도 보이고, 할부 카드 머리글에는 건수만 남는다", () => {
    show([], [inst("냉장고", 200000), inst("세탁기", 112727)]);
    expect(total()).toHaveTextContent(/^312,727원$/);
    expect(detail()).toHaveTextContent(/^구독 0원 · 할부 312,727원$/);
    expect(instHeader()).toHaveTextContent(/^할부 · 2건$/);
  });
  test("둘 다 있음: 기록된 구독·할부 거래가 있어도 한 번씩만 더한다", () => {
    show([sub("넷플릭스", 17000)], [inst("냉장고", 312727)], [
      { id: "T1", subscriptionId: "넷플릭스", amount: 17000, date: "2026-12-05" },
      { id: "T2", installmentId: "냉장고", installmentSeq: 3, amount: 312727, date: "2026-12-10" },
    ]);
    expect(total()).toHaveTextContent(/^329,727원$/);
    expect(detail()).toHaveTextContent(/^구독 17,000원 · 할부 312,727원$/);
  });
  test("둘 다 없음", () => {
    show([], []);
    expect(total()).toHaveTextContent(/^0원$/);
    expect(detail()).toHaveTextContent(/^구독 0원 · 할부 0원$/);
  });
  test("지난달에 끝난 할부는 합계에서 빠지고, 이번 달이 마지막 회차면 들어간다", () => {
    show([], [
      inst("끝난 할부", 50000, { months: 3, startDate: "2026-09-10" }),
      inst("마지막 회차", 30000, { months: 3 }),
    ]);
    expect(total()).toHaveTextContent(/^30,000원$/);
    expect(detail()).toHaveTextContent(/^구독 0원 · 할부 30,000원$/);
    expect(instHeader()).toHaveTextContent(/^할부 · 2건$/);
  });
});
