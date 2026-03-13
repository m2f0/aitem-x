"use client";

import { useState } from "react";
import type { Agent, BmadModule } from "@/lib/types";
import { AgentListItem } from "./AgentListItem";

type StatusFilter = "all" | "working";
type ModuleFilter = "all" | BmadModule;

const MODULE_LABELS: Record<ModuleFilter, string> = {
  all: "ALL",
  core: "CORE",
  bmm: "BMM",
  bmgd: "BMGD",
  bmb: "BMB",
};

interface SidebarProps {
  agents: Agent[];
  onSelectAgent?: (agent: Agent) => void;
  selectedAgentId?: string | null;
}

export function Sidebar({ agents, onSelectAgent, selectedAgentId }: SidebarProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [moduleFilter, setModuleFilter] = useState<ModuleFilter>("all");

  let filtered = agents;
  if (statusFilter === "working") {
    filtered = filtered.filter((a) => a.status === "working");
  }
  if (moduleFilter !== "all") {
    filtered = filtered.filter((a) => a.module === moduleFilter);
  }

  return (
    <aside className="sidebar">
      <h2 className="sidebar__title">TEAM STATUS OVERVIEW</h2>
      <div className="sidebar__filters">
        <button
          className={`sidebar__filter ${statusFilter === "all" ? "sidebar__filter--active" : ""}`}
          onClick={() => setStatusFilter("all")}
        >
          [ALL]
        </button>
        <button
          className={`sidebar__filter ${statusFilter === "working" ? "sidebar__filter--active" : ""}`}
          onClick={() => setStatusFilter("working")}
        >
          [WORK]
        </button>
        <span className="sidebar__count">
          ({filtered.length}/{agents.length})
        </span>
      </div>
      <div className="sidebar__module-filters">
        {(Object.entries(MODULE_LABELS) as [ModuleFilter, string][]).map(
          ([key, label]) => (
            <button
              key={key}
              className={`sidebar__module-btn ${moduleFilter === key ? "sidebar__module-btn--active" : ""}`}
              onClick={() => setModuleFilter(key)}
            >
              {label}
            </button>
          )
        )}
      </div>
      <div className="sidebar__list">
        {filtered.map((agent) => (
          <AgentListItem
            key={agent.id}
            agent={agent}
            selected={agent.id === selectedAgentId}
            onClick={() => onSelectAgent?.(agent)}
          />
        ))}
      </div>
    </aside>
  );
}
