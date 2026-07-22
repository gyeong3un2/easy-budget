import { describe, test, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ChipSelect from "./ChipSelect";

describe("ChipSelect", () => {
  test("옵션을 렌더하고 클릭 시 onPick(id) 호출", () => {
    const onPick = vi.fn();
    render(
      <ChipSelect
        options={[{ id: "a", label: "식비" }, { id: "b", label: "교통" }]}
        isActive={(id) => id === "a"}
        onPick={onPick}
      />,
    );
    expect(screen.getByText("식비")).toBeInTheDocument();
    fireEvent.click(screen.getByText("교통"));
    expect(onPick).toHaveBeenCalledWith("b");
  });

  test("활성 옵션에 accent 스타일 적용", () => {
    render(
      <ChipSelect
        options={[{ id: "a", label: "식비" }]}
        isActive={() => true}
        onPick={() => {}}
      />,
    );
    expect(screen.getByText("식비").className).toContain("var(--accent)");
  });
});
