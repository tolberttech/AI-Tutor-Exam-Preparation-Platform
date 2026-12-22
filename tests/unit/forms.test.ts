import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@/server/guard", () => ({ requireUser: vi.fn() }));
vi.mock("@/server/rate-limit", () => ({ rateLimit: vi.fn() }));
const { flag, formToObject } = await import("@/server/action");

describe("form parsing", () => {
  const schema = z.object({ agree: flag, note: z.string().optional(), tags: z.array(z.string()).default([]) });
  it("reads an unticked checkbox, which browsers do not send, as false", () => expect(schema.parse(formToObject(new FormData()))).toEqual({ agree: false, tags: [] }));
  it("reads ticked boxes, lists and blanks", () => {
    const f = new FormData();
    f.set("agree", "on"); f.set("note", ""); f.append("tags[]", "a"); f.append("tags[]", ""); f.append("tags[]", "b");
    expect(schema.parse(formToObject(f))).toEqual({ agree: true, note: undefined, tags: ["a", "b"] });
  });
});
