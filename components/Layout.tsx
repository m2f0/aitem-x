"use client";

import { useState, createContext, useContext } from "react";
import type { Agent } from "@/lib/types";
import { TopBar } from "./TopBar";
import { BottomBar } from "./BottomBar";
import { ModelProvider, ModelBar } from "./ModelBar";
import { Sidebar } from "./Sidebar";
import { AgentDetail } from "./AgentDetail";
import { DayNightCycle } from "./DayNightCycle";
import { useEasterEggs } from "./EasterEggs";
import { useDashboardContext } from "./AgentsProvider";

const EggContext = createContext<(eggId: string) => void>(() => {});
export const useEggTrigger = () => useContext(EggContext);

export function Layout({ children }: { children: React.ReactNode }) {
  const { agents, sprint, workflows } = useDashboardContext();
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const { triggerEgg, EggPopup } = useEasterEggs();

  return (
    <EggContext.Provider value={triggerEgg}>
      <ModelProvider>
        <div className="layout">
          <DayNightCycle />
          <TopBar onEgg={triggerEgg} />
          <ModelBar />
          <BottomBar agents={agents} sprint={sprint} />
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
          <EggPopup />
        </div>
      </ModelProvider>
    </EggContext.Provider>
  );
}
