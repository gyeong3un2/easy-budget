import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Subscriptions from "./Subscriptions";

const { inst, records } = vi.hoisted(() => ({
  inst: { id: "I1", ledgerId: "L1", name: "냉장고", monthlyAmount: 10000, months: 5, startDate: "2026-09-10", category: "가전", cardId: null },
  records: [1, 2, 3, 4].map((s) => ({ id: `T${s}`, installmentId: "I1", installmentSeq: s, amount: 10000, date: `2026-${String(8 + s).padStart(2, "0")}-10` })),
}));
vi.mock("../hooks/useLiveData", () => ({
  useSubscriptions: () => [{ id: "S1", name: "넷플릭스", amount: 1, intervalMonths: 1, startDate: "2026-01-01" }],
  useInstallments: () => [inst], useTransactions: () => records, useCurrentLedgerId: () => "L1",
  useCards: () => [{ id: "C1", name: "신한" }], useCategories: () => [{ name: "가전" }], useIsOwner: () => false,
}));
vi.mock("../lib/api", () => ({
  addSubscription: vi.fn(), updateSubscription: vi.fn(), deleteSubscription: vi.fn(), catchUpSubscriptions: vi.fn(),
  getCurrentLedgerId: () => "L1", registerInstallment: vi.fn(), updateInstallment: vi.fn(), stopInstallment: vi.fn(),
  loadInstallment: vi.fn(async () => ({ inst, records })), deleteInstallmentWithRecords: vi.fn(),
}));
import { stopInstallment, loadInstallment, deleteInstallmentWithRecords, registerInstallment, updateInstallment } from "../lib/api";

const show = (state?: unknown) => render(<MemoryRouter initialEntries={[{ pathname: "/subscriptions", state }]}><Subscriptions /></MemoryRouter>);
const openSheet = async () => { show({ installmentId: "I1" }); await screen.findByText("할부 수정"); };
const totalInput = () => screen.getByDisplayValue("50,000");
const setTotal = (v: string) => { fireEvent.focus(totalInput()); const el = totalInput(); fireEvent.change(el, { target: { value: v } }); fireEvent.blur(el); };
const confirmSpy = vi.spyOn(window, "confirm");
beforeEach(() => { vi.clearAllMocks(); confirmSpy.mockReturnValue(true); });

describe("일반 멤버(방장 아님)", () => {
  test("할부는 열 수 있고 구독은 잠겨 있다", async () => {
    show();
    expect(screen.getByText("넷플릭스").closest("button")).toBeDisabled();
    expect(screen.getAllByText("추가")).toHaveLength(1);
    fireEvent.click(screen.getByText("냉장고"));
    expect(await screen.findByText("할부 수정")).toBeInTheDocument();
  });
  test("전부 삭제는 건수·합계를 확인받고, 취소하면 지우지 않는다", async () => {
    await openSheet();
    confirmSpy.mockReturnValueOnce(false);
    fireEvent.click(screen.getByText("기록까지 전부 삭제"));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(expect.stringMatching(/4건\(합계 40,000원\)/)));
    expect(deleteInstallmentWithRecords).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText("기록까지 전부 삭제")).toBeEnabled());
    fireEvent.click(screen.getByText("기록까지 전부 삭제"));
    await waitFor(() => expect(deleteInstallmentWithRecords).toHaveBeenCalledWith("I1", { count: 4, sum: 40000 }));
  });
  test("앞으로만 중단 실패는 시트에 남아 알린다", async () => {
    vi.mocked(stopInstallment).mockRejectedValueOnce({ message: "x" });
    await openSheet();
    fireEvent.click(screen.getByText("앞으로만 중단"));
    expect(await screen.findByRole("alert")).toHaveTextContent("처리하지 못했어요");
  });
});

describe("앞으로만 중단", () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 5), toFake: ["Date"] }); });
  afterEach(() => { vi.useRealTimers(); });
  const stop = async () => { await openSheet(); fireEvent.click(screen.getByText("앞으로만 중단")); await waitFor(() => expect(stopInstallment).toHaveBeenCalled()); };
  test("다음 달 이후 회차가 없으면 예전과 같은 안내(이번 달 결제일 전 회차도 유지)", async () => {
    await stop();
    expect(confirmSpy).toHaveBeenCalledWith("'냉장고' 할부를 앞으로만 중단할까요? 이미 기록된 지출은 그대로 남아요.");
    expect(stopInstallment).toHaveBeenCalledWith("I1", "2027-01-01", { count: 0, sum: 0 });
  });
  test("첫 결제일을 미뤄 미래로 간 회차는 건수·합계를 알리고 지운다", async () => {
    const moved = ["2026-11-10", "2026-12-10", "2027-01-10", "2027-02-10"].map((date, i) => ({ ...records[i], date }));
    vi.mocked(loadInstallment).mockResolvedValue({ inst, records: moved } as never);
    await stop();
    vi.mocked(loadInstallment).mockResolvedValue({ inst, records } as never);
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringMatching(/다음 달 이후 회차 2건\(합계 20,000원\)/));
    expect(stopInstallment).toHaveBeenCalledWith("I1", "2027-01-01", { count: 2, sum: 20000 });
  });
});

describe("수정", () => {
  test("금액 변경: 기본은 남은 회차만, 총액은 실제 합계 기준", async () => {
    await openSheet();
    expect(screen.queryByText("남은 회차만")).toBeNull();
    setTotal("60000");
    expect(screen.getByText("남은 회차만")).toBeInTheDocument();
    fireEvent.click(screen.getByText("저장"));
    await waitFor(() => expect(updateInstallment).toHaveBeenCalled());
    expect(vi.mocked(updateInstallment).mock.calls[0][2]).toMatchObject({ monthly: 20000, amountAll: false });
  });
  test("기록 합계 이하 총액은 저장이 막힌다", async () => {
    await openSheet();
    setTotal("30000");
    expect(screen.getByRole("alert")).toHaveTextContent("이미 기록된 금액이 40,000원");
    expect(screen.getByText("저장")).toBeDisabled();
  });
  test("개월 수 변경은 저장 전에 알리고, 취소하면 저장하지 않는다", async () => {
    await openSheet();
    confirmSpy.mockReturnValueOnce(false);
    fireEvent.change(screen.getByDisplayValue("5"), { target: { value: "3" } });
    fireEvent.click(screen.getByText("저장"));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(expect.stringMatching(/1건\(합계 10,000원\)이 지워져요/)));
    expect(updateInstallment).not.toHaveBeenCalled();
  });
});

test("할부 추가: 연속 탭은 1회만, 실패 후 재시도는 같은 id", async () => {
  vi.mocked(registerInstallment).mockRejectedValueOnce({ message: "fetch failed" });
  show();
  fireEvent.click(screen.getByText("추가"));
  fireEvent.change(screen.getByPlaceholderText("예: 아이폰15"), { target: { value: "TV" } });
  const amt = screen.getByPlaceholderText("0");
  fireEvent.focus(amt); fireEvent.change(amt, { target: { value: "90000" } }); fireEvent.blur(amt);
  const btn = screen.getByText("저장");
  fireEvent.click(btn); fireEvent.click(btn);
  await screen.findByRole("alert");
  expect(registerInstallment).toHaveBeenCalledTimes(1);
  fireEvent.click(btn);
  await waitFor(() => expect(registerInstallment).toHaveBeenCalledTimes(2));
  const [a, b] = vi.mocked(registerInstallment).mock.calls.map((c) => c[0].id);
  expect(a).toBe(b);
  expect(a).toMatch(/^[0-9a-f-]{36}$/);
});
