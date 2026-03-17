"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("AITeam Error:", error);
  }, [error]);

  return (
    <div
      style={{
        padding: "2rem",
        fontFamily: "monospace",
        color: "#eaeaea",
        backgroundColor: "#1a1a2e",
        minHeight: "100vh",
      }}
    >
      <h1 style={{ color: "#e94560", marginBottom: "1rem" }}>
        Erro na aplicação
      </h1>
      <pre
        style={{
          background: "#16213e",
          padding: "1rem",
          overflow: "auto",
          fontSize: "14px",
          marginBottom: "1rem",
        }}
      >
        {error.message}
      </pre>
      {error.stack && (
        <details>
          <summary>Stack trace</summary>
          <pre style={{ fontSize: "12px", opacity: 0.8 }}>{error.stack}</pre>
        </details>
      )}
      <button
        onClick={reset}
        style={{
          marginTop: "1rem",
          padding: "8px 16px",
          background: "#e94560",
          border: "none",
          color: "#fff",
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        Tentar novamente
      </button>
    </div>
  );
}
