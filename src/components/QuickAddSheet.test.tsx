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
  getRules: vi.fn().mockResolvedValue([]),
  getCurrentLedgerId: () => "L1",
  getDefaultCard: vi.fn().mockResolvedValue(null),
  registerInstallment: vi.fn(),
}));

describe("QuickAddSheet initialText", () => {
  test("initialText가 입력창에 채워지고 파싱 금액이 표시된다", () => {
    render(<QuickAddSheet initialText="택시 8천" onClose={() => {}} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("택시 8천");
    expect(screen.getByText("8,000")).toBeInTheDocument();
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
});
