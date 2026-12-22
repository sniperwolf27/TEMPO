"use client";

/** Last-resort boundary for errors in the root layout. Renders its own document, so styles are inline. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es">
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
        <title>Algo salió mal · Tempo</title>
        <main style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Algo salió mal</h1>
          <p style={{ color: "#86868b", fontSize: 15, lineHeight: 1.45 }}>Tempo encontró un error inesperado. Inténtalo de nuevo.</p>
          <button
            onClick={() => retry()}
            style={{ marginTop: 12, background: "#0071e3", color: "#fff", border: 0, borderRadius: 980, padding: "10px 20px", fontSize: 15, cursor: "pointer" }}
          >
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
