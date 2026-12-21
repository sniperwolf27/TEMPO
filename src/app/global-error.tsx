"use client";

/** Last-resort boundary for errors in the root layout. Renders its own document, so styles are inline. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Helvetica, Arial, sans-serif',
          background: "#f5f5f7",
          color: "#1d1d1f",
        }}
      >
        <title>Something went wrong · Tempo</title>
        <main style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#86868b", fontSize: 15, lineHeight: 1.45 }}>Tempo hit an unexpected error. Please try again.</p>
          <button
            onClick={() => retry()}
            style={{ marginTop: 12, background: "#0071e3", color: "#fff", border: 0, borderRadius: 980, padding: "10px 20px", fontSize: 15, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
