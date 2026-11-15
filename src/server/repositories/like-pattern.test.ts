import { describe, expect, it } from "vitest";
import { escapeLike } from "./like-pattern";

describe("escapeLike", () => {
  it("escapes LIKE wildcards and the escape character itself", () => {
    expect(escapeLike("100%")).toBe(String.raw`100\%`);
    expect(escapeLike("snake_case")).toBe(String.raw`snake\_case`);
    expect(escapeLike(String.raw`C:\path`)).toBe(String.raw`C:\\path`);
    expect(escapeLike("plain text")).toBe("plain text");
  });
});
