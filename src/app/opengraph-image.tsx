import { ImageResponse } from "next/og";

/*
 * Social preview (LinkedIn, Slack, X…), generated at build time from JSX: no design file to
 * keep in sync, and the copy matches the landing page. Static, so it costs nothing at runtime.
 */
export const alt = "HireTrack: every application, every answer, in one place.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const COLUMNS = [
  { label: "Wishlist", color: "#94a3b8", cards: 3 },
  { label: "Applied", color: "#0ea5e9", cards: 2 },
  { label: "Interview", color: "#8b5cf6", cards: 2 },
  { label: "Offer", color: "#10b981", cards: 1 },
] as const;

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "#0a0a0a",
        color: "#fafafa",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 14,
            background: "#fafafa",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#0a0a0a"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
            <path d="M22 13a18.15 18.15 0 0 1-20 0" />
            <rect width="20" height="14" x="2" y="6" rx="2" />
          </svg>
        </div>
        <div style={{ fontSize: 44, fontWeight: 700 }}>HireTrack</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1, maxWidth: 900 }}>
          Every application, every answer, in one place.
        </div>
        <div style={{ fontSize: 30, color: "#a3a3a3" }}>
          Kanban board · AI match score · Follow-up reminders · Statistics
        </div>
      </div>

      <div style={{ display: "flex", gap: 20 }}>
        {COLUMNS.map((column) => (
          <div
            key={column.label}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              width: 250,
              padding: 16,
              borderRadius: 16,
              background: "#171717",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22 }}>
              <div style={{ width: 12, height: 12, borderRadius: 6, background: column.color }} />
              {column.label}
            </div>
            {Array.from({ length: column.cards }, (_, i) => (
              <div key={i} style={{ height: 14, borderRadius: 7, background: "#262626" }} />
            ))}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
