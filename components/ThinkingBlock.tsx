"use client";

import React, { useState } from "react";

interface ThinkingBlockProps {
  content: string;
  defaultOpen?: boolean;
}

export function ThinkingBlock({ content, defaultOpen = false }: ThinkingBlockProps) {
  const [open, setOpen] = useState(defaultOpen);
  const lines = content.split("\n").filter((l) => l.trim());
  const preview = lines[0]?.slice(0, 80) || "Reasoning...";

  return (
    <div className={`thinking-block ${open ? "thinking-block--open" : ""}`}>
      <button
        className="thinking-block__toggle"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="thinking-block__icon">{open ? "▾" : "▸"}</span>
        <span className="thinking-block__label">Thinking</span>
        {!open && (
          <span className="thinking-block__preview">{preview}</span>
        )}
      </button>
      {open && (
        <div className="thinking-block__body">
          {lines.map((line, i) => (
            <p key={i} className="thinking-block__line">{line}</p>
          ))}
        </div>
      )}
    </div>
  );
}
