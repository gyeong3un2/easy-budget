import { describe, test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import QuickAddSheet from "./QuickAddSheet";

// QuickAddSheet가 의존하는 데이터 훅/ api를 가볍게 목킹 (Supabase 접근 차단)
vi.mock("../hooks/useLiveData", () => ({ useCategories: () => [{ name: "식비" }] }));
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
});
