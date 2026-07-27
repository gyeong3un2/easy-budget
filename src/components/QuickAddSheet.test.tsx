import { describe, test, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import QuickAddSheet from "./QuickAddSheet";

// QuickAddSheet가 의존하는 데이터 훅/ api를 가볍게 목킹 (Supabase 접근 차단)
vi.mock("../hooks/useLiveData", () => ({
  useCategories: () => [{ name: "식비" }],
  useLedgers: () => [{ id: "L1", name: "내 가계부" }, { id: "L2", name: "오빠랑" }],
}));
vi.mock("../hooks/useTxFormMeta", () => ({
  useTxFormMeta: () => ({ cards: [], members: [], myMemberId: undefined }),
}));
vi.mock("../lib/api", () => ({
  addTransaction: vi.fn(),
  addCategory: vi.fn(),
  getRules: vi.fn().mockResolvedValue([]),
  getIncomeKeywords: vi.fn().mockResolvedValue([{ keyword: "월급", source: "default" }]),
  getCurrentLedgerId: () => "L1",
  getDefaultCard: vi.fn().mockResolvedValue(null),
  registerInstallment: vi.fn(),
  getBudgets: vi.fn().mockResolvedValue([]),
  getBudgetConfig: vi.fn().mockResolvedValue({ enabled: false, warnPct: 80 }),
  upsertBudget: vi.fn().mockResolvedValue(undefined),
  upsertBudgetConfig: vi.fn().mockResolvedValue(undefined),
}));

describe("QuickAddSheet initialText", () => {
  test("initialText가 입력창에 채워지고 파싱 금액이 표시된다", () => {
    render(<QuickAddSheet initialText="택시 8천" onClose={() => {}} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("택시 8천");
    expect(screen.getByText(/8,000원/)).toBeInTheDocument();
  });

  test("initialLedgerId 대상 장부로 저장된다", async () => {
    const api = await import("../lib/api");
    render(<QuickAddSheet initialText="택시 8천" initialLedgerId="L2" onClose={() => {}} />);
    fireEvent.click(screen.getByText("저장"));
    await vi.waitFor(() => {
      expect(api.addTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ ledgerId: "L2", amount: 8000 }),
      );
    });
  });

  test("수입 키워드가 들어오면 종류 칩이 '수입'으로 시작한다", async () => {
    render(<QuickAddSheet initialText="월급 300만" onClose={() => {}} />);
    await screen.findByText("수입");
    expect(screen.getByText("수입")).toBeInTheDocument();
    // 수입이면 요약에 금액만(분류 없음)
    expect(screen.getByText(/3,000,000원/)).toBeInTheDocument();
  });

  test("칩을 직접 누르면 이후 자동감지가 멈춘다", async () => {
    render(<QuickAddSheet initialText="스타벅스 5000" onClose={() => {}} />);
    const chip = await screen.findByText("지출");
    fireEvent.click(chip);                                          // 지출 → 수입 (수동)
    expect(screen.getByText("수입")).toBeInTheDocument();
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "월급 300만" } });   // 수입 키워드지만
    expect(screen.getByText("수입")).toBeInTheDocument();           // kindTouched=true → 그대로 수입
  });
});
