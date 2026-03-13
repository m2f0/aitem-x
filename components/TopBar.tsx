"use client";

import { useEffect, useState } from "react";
import { useDashboardContext } from "./AgentsProvider";

export function TopBar() {
  const { config } = useDashboardContext();
  const [time, setTime] = useState("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      );
    };
    updateTime();
    const id = setInterval(updateTime, 1000);
    return () => clearInterval(id);
  }, []);

  const projectName = config?.projectName ?? "TEAM OVERVIEW";
  const version = config?.version ?? "1.0";

  return (
    <header className="top-bar">
      <span className="top-bar__title">
        {projectName.toUpperCase()} — BMAD v{version}
      </span>
      <span className="top-bar__clock">TIME {time}</span>
    </header>
  );
}
