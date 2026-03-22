"use client";

import { createContext, useContext, useState } from "react";
import { TopBar } from "./TopBar";
import { BottomBar } from "./BottomBar";
import { ModelProvider, ModelBar } from "./ModelBar";
import { FilterProvider } from "./FilterContext";
import { DayNightCycle } from "./DayNightCycle";
import { ThemeProvider, useTheme } from "./ThemeProvider";
import { useEasterEggs } from "./EasterEggs";
import { useDashboardContext } from "./AgentsProvider";
import { MemoryVault } from "./MemoryVault";
import { StarfieldCanvas } from "./StarfieldCanvas";

const EggContext = createContext<(eggId: string) => void>(() => {});
export const useEggTrigger = () => useContext(EggContext);

function LayoutInner({ children }: { children: React.ReactNode }) {
  const { agents, sprint } = useDashboardContext();
  const { triggerEgg, EggPopup } = useEasterEggs();
  const [vaultOpen, setVaultOpen] = useState(false);
  const { theme } = useTheme();

  return (
    <EggContext.Provider value={triggerEgg}>
      <ModelProvider>
        <FilterProvider agents={agents ?? []}>
          <div className="layout">
            <DayNightCycle />
            {theme === "hybrid" && <StarfieldCanvas />}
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
    </EggContext.Provider>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LayoutInner>{children}</LayoutInner>
    </ThemeProvider>
  );
}
