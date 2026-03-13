"use client";

import type { Agent } from "@/lib/types";
import { PixelAvatar } from "../PixelAvatar";
import { useDashboardContext } from "../AgentsProvider";

interface ConferenceRoomProps {
  agents: Agent[];
  selectedIds: Set<string>;
  onAgentClick: (agent: Agent, element: HTMLElement, e: React.MouseEvent) => void;
}

export function ConferenceRoom({ agents, selectedIds, onAgentClick }: ConferenceRoomProps) {
  const { session, clearWorkflow } = useDashboardContext();
  const inRoom = agents.filter((a) => a.location === "conference");
  const hasActiveWorkflow = session?.activeWorkflow != null;
  const count = inRoom.length;

  const avatarSize = count > 10 ? 24 : count > 6 ? 28 : 36;

  if (count === 0 && !hasActiveWorkflow) return null;

  return (
    <div className={`room room--conference ${hasActiveWorkflow ? "room--active-workflow" : ""}`}>
      <h3 className="room__title">
        CONFERENCE ROOM
        {count > 0 && <span className="room__agent-count"> ({count})</span>}
      </h3>
      {hasActiveWorkflow && (
        <div className="room__workflow-banner">
          <span className="room__workflow-icon">&#x1F389;</span>
          <span className="room__workflow-label">
            {session.workflowLabel.toUpperCase()} — {count} AGENTS
          </span>
          <button
            className="room__workflow-end"
            onClick={clearWorkflow}
            title="End workflow"
          >
            ✕
          </button>
        </div>
      )}
      <div className="room__content">
        <div className="conference-grid" data-count={count}>
          {inRoom.map((a) => (
            <div
              key={a.id}
              className={`conference-grid__seat ${selectedIds.has(a.id) ? "conference-grid__seat--selected" : ""}`}
              title={a.displayName}
              onClick={(e) => onAgentClick(a, e.currentTarget, e)}
            >
              <PixelAvatar agentId={a.id} size={avatarSize} />
              <span className="conference-grid__name">{a.displayName}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
