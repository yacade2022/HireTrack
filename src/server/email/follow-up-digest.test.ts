import { describe, expect, it } from "vitest";
import { buildFollowUpDigest, escapeHtml } from "./follow-up-digest";

const NOW = new Date("2026-11-14T08:00:00Z");

function item(
  overrides: Partial<{ jobTitle: string; companyName: string; appliedAt: string }> = {},
) {
  return {
    reminderId: "r1",
    applicationId: "app1",
    jobTitle: "Backend Engineer",
    companyName: "Acme",
    appliedAt: "2026-11-04T00:00:00.000Z",
    ...overrides,
  };
}

describe("buildFollowUpDigest", () => {
  it("names the company when there is a single application", () => {
    const { subject, text } = buildFollowUpDigest(
      { to: "a@example.com", name: "Jordan Lee", items: [item()] },
      NOW,
    );
    expect(subject).toBe("Time to follow up with Acme");
    expect(text).toContain("Hi Jordan,");
    expect(text).toContain("10 days ago");
    expect(text).toMatch(/\/dashboard\/applications\/app1/);
    expect(text).toMatch(/\/dashboard\/settings/);
  });

  it("counts the applications in the subject when there are several", () => {
    const { subject } = buildFollowUpDigest(
      { to: "a@example.com", name: null, items: [item(), item({ companyName: "Globex" })] },
      NOW,
    );
    expect(subject).toBe("Time to follow up on 2 applications");
  });

  it("escapes user-provided text in the HTML version", () => {
    const { html } = buildFollowUpDigest(
      {
        to: "a@example.com",
        name: "<script>x</script>",
        items: [item({ jobTitle: '<img src=x onerror="alert(1)">' })],
      },
      NOW,
    );
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it.each([
    [" Jordan  Lee", "Hi Jordan,"],
    ["   ", "Hi,"],
    ["", "Hi,"],
  ])("greets the name %j as %j", (name, greeting) => {
    const { text } = buildFollowUpDigest({ to: "a@example.com", name, items: [item()] }, NOW);
    expect(text.split("\n")[0]).toBe(greeting);
  });

  it("uses the singular for one day", () => {
    const { text } = buildFollowUpDigest(
      { to: "a@example.com", name: null, items: [item({ appliedAt: "2026-11-13T00:00:00.000Z" })] },
      NOW,
    );
    expect(text).toContain("1 day ago");
  });
});

describe("escapeHtml", () => {
  it("escapes the five significant characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });
});
