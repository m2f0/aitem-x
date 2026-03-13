"use client";

import { createContext, useContext } from "react";
import type { Agent } from "@/lib/types";
import { useDashboard, type DashboardData } from "@/lib/useAgents";

const DashboardContext = createContext<DashboardData>({
  agents: [],
  workflows: [],
  sprint: null,
  config: null,
  session: null,
  loading: true,
  error: null,
  updateSprint: async () => {},
  activateWorkflow: async () => {},
  clearWorkflow: async () => {},
});

export function AgentsProvider({ children }: { children: React.ReactNode }) {
  const data = useDashboard();
  return (
    <DashboardContext.Provider value={data}>{children}</DashboardContext.Provider>
  );
}

export function useDashboardContext(): DashboardData {
  return useContext(DashboardContext);
}

export function useAgentsContext(): Agent[] {
  return useContext(DashboardContext).agents;
}
