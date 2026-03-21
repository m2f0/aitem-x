"use client";

import { useState, useCallback } from "react";

interface CopyButtonProps {
  text: string;
  className?: string;
}

export function CopyButton({ text, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        /* clipboard API unavailable */
      }
    },
    [text]
  );

  return (
    <button
      className={`copy-btn ${copied ? "copy-btn--copied" : ""} ${className ?? ""}`}
      onClick={handleCopy}
      title={copied ? "Copiado!" : "Copiar"}
      aria-label={copied ? "Copiado" : "Copiar texto"}
    >
      {copied ? "✓" : "⧉"}
    </button>
  );
}
