import { describe, test, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import BudgetBanner from "./BudgetBanner";

describe("BudgetBanner", () => {
  test("ok면 아무것도 렌더 안 함", () => {
    const { container } = render(<BudgetBanner status="ok" overBy={0} pct={50} />);
    expect(container.firstChild).toBeNull();
  });
  test("warn이면 사용률 문구", () => {
    render(<BudgetBanner status="warn" overBy={0} pct={88} />);
    expect(screen.getByText(/88%/)).toBeTruthy();
  });
  test("over면 초과액 문구", () => {
    render(<BudgetBanner status="over" overBy={120000} pct={108} />);
    expect(screen.getByText(/120,000원 넘었어요/)).toBeTruthy();
  });
});
