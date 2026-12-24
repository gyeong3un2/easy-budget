import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Subscriptions from "./Subscriptions";

const { inst, records, washer, lid } = vi.hoisted(() => ({
  washer: { id: "I2", ledgerId: "L1", name: "세탁기", monthlyAmount: 11000, months: 5, startDate: "2026-09-10", category: "가전", cardId: null },
  lid: { current: "L1" },
  inst: { id: "I1", ledgerId: "L1", name: "냉장고", monthlyAmount: 10000, months: 5, startDate: "2026-09-10", category: "가전", cardId: null },
  records: [1, 2, 3, 4].map((s) => ({ id: `T${s}`, installmentId: "I1", installmentSeq: s, amount: 10000, date: `2026-${String(8 + s).padStart(2, "0")}-10` })),
}));
vi.mock("../hooks/useLiveData", () => ({
  useSubscriptions: () => [{ id: "S1", name: "넷플릭스", amount: 1, intervalMonths: 1, startDate: "2026-01-01" }],
  useInstallments: () => [inst, washer], useTransactions: () => records, useCurrentLedgerId: () => lid.current,
  useCards: () => [{ id: "C1", name: "신한" }], useCategories: () => [{ name: "가전" }], useIsOwner: () => false,
}));
vi.mock("../lib/api", () => ({
  addSubscription: vi.fn(), updateSubscription: vi.fn(), deleteSubscription: vi.fn(), catchUpSubscriptions: vi.fn(),
  getCurrentLedgerId: () => "L1", registerInstallment: vi.fn(), updateInstallment: vi.fn(), stopInstallment: vi.fn(),
  loadInstallment: vi.fn(async () => ({ inst, records })), deleteInstallmentWithRecords: vi.fn(),
}));
import { stopInstallment, loadInstallment, deleteInstallmentWithRecords, registerInstallment, updateInstallment } from "../lib/api";

const show = (state?: unknown) => render(<MemoryRouter initialEntries={[{ pathname: "/subscriptions", state }]}><Subscriptions /></MemoryRouter>);
const view = (state?: unknown) => <MemoryRouter initialEntries={[{ pathname: "/subscriptions", state }]}><Subscriptions /></MemoryRouter>;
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

describe("응답이 늦는 망에서 할부 열기", () => {
  type Loaded = Awaited<ReturnType<typeof loadInstallment>>;
  const pending: Record<string, { ok: (v: Loaded) => void; fail: (e: unknown) => void }> = {};
  const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
  const all: Record<string, unknown> = { I1: { inst, records }, I2: { inst: washer, records: [] } };
  const reply = (id: string) => act(async () => pending[id].ok(all[id] as Loaded));
  beforeEach(() => {
    lid.current = "L1";
    vi.mocked(loadInstallment).mockImplementation((id) => new Promise((ok, fail) => { pending[id] = { ok, fail }; }));
  });
  afterEach(() => { vi.mocked(loadInstallment).mockImplementation(async () => ({ inst, records }) as unknown as Loaded); });

  test.each([["I2", "I1"], ["I1", "I2"]])("연달아 누르면 응답 순서(%s 먼저)와 관계없이 마지막에 누른 할부에 저장된다", async (first, second) => {
    show();
    fireEvent.click(screen.getByText("세탁기"));
    fireEvent.click(screen.getByText("냉장고"));
    await reply(first); await reply(second);
    expect(screen.getByDisplayValue("냉장고")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("세탁기")).toBeNull();
    fireEvent.click(screen.getByText("저장"));
    await reply("I1");
    await waitFor(() => expect(updateInstallment).toHaveBeenCalled());
    const [target, form] = vi.mocked(updateInstallment).mock.calls[0];
    expect([target.id, form.name]).toEqual(["I1", "냉장고"]);
  });
  test("누른 직후 '추가'를 누르면 늦은 응답을 버리고 새 할부로 등록한다", async () => {
    show();
    fireEvent.click(screen.getByText("냉장고"));
    fireEvent.click(screen.getByText("추가"));
    fireEvent.change(screen.getByPlaceholderText("예: 아이폰15"), { target: { value: "TV" } });
    fireEvent.change(screen.getByPlaceholderText("0"), { target: { value: "90000" } });
    await reply("I1");
    expect(screen.getByText("할부 추가")).toBeInTheDocument();
    fireEvent.click(screen.getByText("저장"));
    await waitFor(() => expect(registerInstallment).toHaveBeenCalledWith(expect.objectContaining({ name: "TV", total: 90000 })));
    expect(updateInstallment).not.toHaveBeenCalled();
  });
  test("'추가' 시트를 닫은 뒤 온 응답으로 시트가 열리지 않는다", async () => {
    show();
    fireEvent.click(screen.getByText("냉장고"));
    fireEvent.click(screen.getByText("추가"));
    fireEvent.click(document.querySelector(".fixed.inset-0")!);
    await waitFor(() => expect(screen.queryByText("할부 추가")).toBeNull());
    await reply("I1");
    expect(screen.queryByText("할부 수정")).toBeNull();
  });
  test("가계부를 바꾼 뒤 온 응답과 오류는 버린다", async () => {
    const { rerender } = show();
    fireEvent.click(screen.getByText("냉장고"));
    lid.current = "L2"; rerender(view());
    await reply("I1");
    expect(screen.queryByText("할부 수정")).toBeNull();
    fireEvent.click(screen.getByText("냉장고"));
    lid.current = "L1"; rerender(view());
    await act(async () => pending.I1.fail(new Error("x")));
    expect(alertSpy).not.toHaveBeenCalled();
  });
  test("'할부 관리'로 들어온 자동 열기도 다른 할부를 누르면 버린다", async () => {
    show({ installmentId: "I1" });
    await waitFor(() => expect(loadInstallment).toHaveBeenCalledWith("I1"));
    fireEvent.click(screen.getByText("세탁기"));
    await reply("I2"); await reply("I1");
    expect(screen.getByDisplayValue("세탁기")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("냉장고")).toBeNull();
  });
  test("기다리는 동안 누른 줄에 표시하고, 응답이 오면 없앤다", async () => {
    show();
    const row = screen.getByText("냉장고").closest("button")!;
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-busy", "true");
    await reply("I1");
    expect(row).toHaveAttribute("aria-busy", "false");
  });
  test("저장 중 닫고 다른 할부를 열면, 늦게 끝난 저장이 새 시트를 닫지 않는다", async () => {
    let done = () => {};
    vi.mocked(updateInstallment).mockImplementationOnce(() => new Promise((r) => { done = () => r(undefined); }));
    show();
    fireEvent.click(screen.getByText("냉장고")); await reply("I1");
    fireEvent.click(screen.getByText("저장")); await reply("I1");
    await waitFor(() => expect(updateInstallment).toHaveBeenCalled());
    fireEvent.click(document.querySelector(".fixed.inset-0")!);
    await waitFor(() => expect(screen.queryByText("할부 수정")).toBeNull());
    fireEvent.click(screen.getByText("세탁기"));
    await act(async () => done());
    await reply("I2");
    expect(screen.getByDisplayValue("세탁기")).toBeInTheDocument();
  });
});
