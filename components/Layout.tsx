"use client";

import { createContext, useContext, useState } from "react";
import { TopBar } from "./TopBar";
import { BottomBar } from "./BottomBar";
import { ModelProvider, ModelBar } from "./ModelBar";
import { FilterProvider } from "./FilterContext";
import { DayNightCycle } from "./DayNightCycle";
import { ThemeProvider } from "./ThemeProvider";
import { useEasterEggs } from "./EasterEggs";
import { useDashboardContext } from "./AgentsProvider";
import { MemoryVault } from "./MemoryVault";

const EggContext = createContext<(eggId: string) => void>(() => {});
export const useEggTrigger = () => useContext(EggContext);

export function Layout({ children }: { children: React.ReactNode }) {
  const { agents, sprint } = useDashboardContext();
  const { triggerEgg, EggPopup } = useEasterEggs();
  const [vaultOpen, setVaultOpen] = useState(false);

  return (
    <EggContext.Provider value={triggerEgg}>
      <ThemeProvider>
      <ModelProvider>
        <FilterProvider agents={agents ?? []}>
          <div className="layout">
            <DayNightCycle />
            <TopBar onEgg={triggerEgg} onOpenVault={() => setVaultOpen(true)} />
            <ModelBar />
            <BottomBar sprint={sprint} />
            <div className="layout__body">
              <main className="layout__main">{children}</main>
            </div>
            <EggPopup />
            <MemoryVault open={vaultOpen} onClose={() => setVaultOpen(false)} />
          </div>
        </FilterProvider>
      </ModelProvider>
      </ThemeProvider>
    </EggContext.Provider>
  );
}
