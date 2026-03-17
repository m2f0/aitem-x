"use client";

import { useState, useMemo, createContext, useContext } from "react";
import type { Agent, BmadModule } from "@/lib/types";

type StatusFilter = "all" | "working";
type ModuleFilter = "all" | BmadModule;

const MODULE_LABELS: Record<ModuleFilter, string> = {
  all: "ALL",
  core: "CORE",
  bmm: "BMM",
  bmgd: "BMGD",
  bmb: "BMB",
};

interface FilterContextValue {
  statusFilter: StatusFilter;
  moduleFilter: ModuleFilter;
  setStatusFilter: (f: StatusFilter) => void;
  setModuleFilter: (f: ModuleFilter) => void;
  filteredAgents: Agent[];
  totalCount: number;
  moduleLabels: typeof MODULE_LABELS;
}

const FilterContext = createContext<FilterContextValue | null>(null);

export function useFilterContext(): FilterContextValue {
  const ctx = useContext(FilterContext);
  if (!ctx) throw new Error("useFilterContext must be used within FilterProvider");
  return ctx;
}

export function FilterProvider({
  agents,
  children,
}: {
  agents: Agent[];
  children: React.ReactNode;
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [moduleFilter, setModuleFilter] = useState<ModuleFilter>("all");

  const filteredAgents = useMemo(() => {
    let result = agents;
    if (statusFilter === "working") {
      result = result.filter((a) => a.status === "working");
    }
    if (moduleFilter !== "all") {
      result = result.filter((a) => a.module === moduleFilter);
    }
    return result;
  }, [agents, statusFilter, moduleFilter]);

  const value: FilterContextValue = {
    statusFilter,
    moduleFilter,
    setStatusFilter,
    setModuleFilter,
    filteredAgents,
    totalCount: agents.length,
    moduleLabels: MODULE_LABELS,
  };

  return (
    <FilterContext.Provider value={value}>{children}</FilterContext.Provider>
  );
}

export { MODULE_LABELS };
export type { StatusFilter, ModuleFilter };
