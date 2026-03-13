"use client";

import { useState, useCallback, useRef } from "react";
import type { Agent } from "@/lib/types";
import { ConferenceRoom } from "./rooms/ConferenceRoom";
import { WorkspaceGrid } from "./WorkspaceGrid";
import { CommandPopup } from "./CommandPopup";
import { useDashboardContext } from "./AgentsProvider";

export function MainContent() {
  const { agents, loading } = useDashboardContext();
  const workspaceAgents = agents.filter((a) => a.location === "workspace");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [popupAnchor, setPopupAnchor] = useState<DOMRect | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleAgentClick = useCallback(
    (agent: Agent, element: HTMLElement, e: React.MouseEvent) => {
      const rect = element.getBoundingClientRect();

      if (e.ctrlKey || e.metaKey) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(agent.id)) {
            next.delete(agent.id);
          } else {
            next.add(agent.id);
          }
          if (next.size > 0) setPopupAnchor(rect);
          else setPopupAnchor(null);
          return next;
        });
      } else {
        if (selectedIds.has(agent.id) && selectedIds.size === 1) {
          setSelectedIds(new Set());
          setPopupAnchor(null);
        } else {
          setSelectedIds(new Set([agent.id]));
          setPopupAnchor(rect);
        }
      }
    },
    [selectedIds]
  );

  const handleClosePopup = useCallback(() => {
    setSelectedIds(new Set());
    setPopupAnchor(null);
  }, []);

  const handleSendCommand = useCallback(
    (command: string, targetAgents: Agent[]) => {
      const agentNames = targetAgents.map((a) => a.id).join(", ");
      console.log(`[CMD] → ${agentNames}: ${command}`);
      handleClosePopup();
    },
    [handleClosePopup]
  );

  const selectedAgents = agents.filter((a) => selectedIds.has(a.id));
  const containerRect = containerRef.current?.getBoundingClientRect();

  if (loading && agents.length === 0) {
    return (
      <div className="main-content">
        <div className="loading-indicator">LOADING BMAD DATA...</div>
      </div>
    );
  }

  return (
    <div className="main-content" ref={containerRef}>
      <ConferenceRoom
        agents={agents}
        selectedIds={selectedIds}
        onAgentClick={handleAgentClick}
      />
      <WorkspaceGrid
        agents={workspaceAgents}
        selectedIds={selectedIds}
        onAgentClick={handleAgentClick}
      />
      {popupAnchor && selectedAgents.length > 0 && containerRect && (
        <CommandPopup
          agents={selectedAgents}
          anchorRect={popupAnchor}
          containerRect={containerRect}
          onSend={handleSendCommand}
          onClose={handleClosePopup}
        />
      )}
    </div>
  );
}
