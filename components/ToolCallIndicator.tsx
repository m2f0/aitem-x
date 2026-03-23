"use client";

import React from "react";

const KIND_META: Record<string, { icon: string; label: string }> = {
  read:     { icon: "📄", label: "Read" },
  edit:     { icon: "✏️", label: "Edit" },
  write:    { icon: "💾", label: "Write" },
  delete:   { icon: "🗑", label: "Delete" },
  search:   { icon: "🔍", label: "Search" },
  grep:     { icon: "🔍", label: "Grep" },
  find:     { icon: "🔍", label: "Search" },
  execute:  { icon: "▸_", label: "Terminal" },
  terminal: { icon: "▸_", label: "Terminal" },
  shell:    { icon: "▸_", label: "Terminal" },
  list:     { icon: "📁", label: "List" },
  ls:       { icon: "📁", label: "List" },
  glob:     { icon: "📂", label: "Glob" },
  todo:     { icon: "☑", label: "Todo" },
  other:    { icon: "⚙", label: "Tool" },
};

interface ToolCallIndicatorProps {
  phase: "start" | "end";
  content: string;
}

export function ToolCallIndicator({ phase, content }: ToolCallIndicatorProps) {
  // Format: "kind | summary | detail"
  const parts = content.split(" | ");
  const rawKind = (parts[0] ?? "tool").trim().toLowerCase();
  const summary = parts.slice(1).join(" | ").trim();

  const meta = KIND_META[rawKind]
    ?? KIND_META[rawKind.replace(/\s+/g, "")]
    ?? { icon: "⚙", label: parts[0]?.trim() || "Tool" };

  const isCompleted = phase === "end";

  return (
    <div className={`tool-indicator tool-indicator--${phase}`}>
      <span className="tool-indicator__icon">{meta.icon}</span>
      <span className="tool-indicator__tool">{meta.label}</span>
      {summary && (
        <span className="tool-indicator__summary">{summary}</span>
      )}
      {!isCompleted && (
        <span className="tool-indicator__running">...</span>
      )}
    </div>
  );
}
