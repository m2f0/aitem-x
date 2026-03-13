"use client";

import { useState } from "react";
import type { BmadWorkflow } from "@/lib/types";

interface WorkflowPanelProps {
  workflows: BmadWorkflow[];
}

const MODULE_COLORS: Record<string, string> = {
  core: "#9b59b6",
  bmm: "#3498db",
  bmgd: "#e74c3c",
  bmb: "#f39c12",
};

export function WorkflowPanel({ workflows }: WorkflowPanelProps) {
  const [filter, setFilter] = useState<string>("all");
  const [copied, setCopied] = useState<string | null>(null);

  const modules = ["all", ...Array.from(new Set(workflows.map((w) => w.module)))];

  const filtered =
    filter === "all" ? workflows : workflows.filter((w) => w.module === filter);

  const handleCopy = (workflow: BmadWorkflow) => {
    const cmd = `@bmad/${workflow.module}/workflows/${workflow.name}`;
    navigator.clipboard.writeText(cmd).then(() => {
      setCopied(workflow.name);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  return (
    <div className="panel workflow-panel">
      <h3 className="panel__title">
        WORKFLOWS ({filtered.length})
      </h3>
      <div className="workflow-panel__filters">
        {modules.map((m) => (
          <button
            key={m}
            className={`sidebar__module-btn ${filter === m ? "sidebar__module-btn--active" : ""}`}
            onClick={() => setFilter(m)}
          >
            {m.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="workflow-panel__list">
        {filtered.map((w) => (
          <div key={`${w.module}-${w.name}`} className="workflow-panel__item">
            <span
              className="workflow-panel__module-dot"
              style={{ background: MODULE_COLORS[w.module] ?? "#888" }}
            />
            <div className="workflow-panel__info">
              <span className="workflow-panel__name">{w.name}</span>
              <span className="workflow-panel__desc">
                {w.description.length > 80
                  ? w.description.slice(0, 80) + "..."
                  : w.description}
              </span>
            </div>
            <button
              className="workflow-panel__copy-btn"
              onClick={() => handleCopy(w)}
              title="Copy @reference"
            >
              {copied === w.name ? "✓" : "⎘"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
