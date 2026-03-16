"use client";

import { useState } from "react";
import type { Agent } from "@/lib/types";
import { TopBar } from "./TopBar";
import { BottomBar } from "./BottomBar";
import { Sidebar } from "./Sidebar";
import { AgentDetail } from "./AgentDetail";
import { DayNightCycle } from "./DayNightCycle";
import { useDashboardContext } from "./AgentsProvider";

export function Layout({ children }: { children: React.ReactNode }) {
  const { agents, sprint, workflows } = useDashboardContext();
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);

  return (
    <div className="layout">
      <DayNightCycle />
      <TopBar />
      <div className="layout__body">
        <Sidebar
          agents={agents}
          onSelectAgent={setSelectedAgent}
          selectedAgentId={selectedAgent?.id}
        />
        <main className="layout__main">
          {children}
          {selectedAgent && (
            <AgentDetail
              agent={selectedAgent}
              workflows={workflows}
              sprint={sprint}
              onClose={() => setSelectedAgent(null)}
            />
          )}
        </main>
      </div>
      <BottomBar agents={agents} sprint={sprint} />
    </div>
  );
}
