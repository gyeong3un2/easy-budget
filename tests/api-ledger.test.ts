import { describe, it, expect, vi, beforeEach } from "vitest";

const update = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
const from = vi.fn().mockReturnValue({ update });

vi.mock("../src/lib/supabase", () => ({
  supabase: { from: (...a: unknown[]) => from(...a) },
}));

import { updateLedger } from "../src/lib/api";

describe("updateLedger", () => {
  beforeEach(() => { from.mockClear(); update.mockClear(); });

  it("updates only the provided fields on the ledgers table", async () => {
    await updateLedger("led-1", { name: "새이름", icon: "home" });
    expect(from).toHaveBeenCalledWith("ledgers");
    expect(update).toHaveBeenCalledWith({ name: "새이름", icon: "home" });
  });

  it("supports partial patch (name only)", async () => {
    await updateLedger("led-1", { name: "이름만" });
    expect(update).toHaveBeenCalledWith({ name: "이름만" });
  });
});
