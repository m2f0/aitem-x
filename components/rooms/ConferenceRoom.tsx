"use client";

import type { Agent } from "@/lib/types";
import { PixelAvatar } from "../PixelAvatar";
import { ThinkingBubble } from "../ThinkingBubble";
import { useDashboardContext } from "../AgentsProvider";

interface ConferenceRoomProps {
  agents: Agent[];
  selectedIds: Set<string>;
  thinkingIds: Set<string>;
  onAgentClick: (agent: Agent, element: HTMLElement, e: React.MouseEvent) => void;
}

export function ConferenceRoom({
  agents,
  selectedIds,
  thinkingIds,
  onAgentClick,
}: ConferenceRoomProps) {
  const { session, clearWorkflow } = useDashboardContext();
  const inRoom = agents.filter((a) => a.location === "conference");
  const hasActiveWorkflow = session?.activeWorkflow != null;
  const count = inRoom.length;

  const avatarSize = count > 10 ? 24 : count > 6 ? 28 : 36;
  const bubbleSize = count > 6 ? "sm" : "md";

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
          {inRoom.map((a) => {
            const isThinking = thinkingIds.has(a.id);
            return (
              <div
                key={a.id}
                data-agent-id={a.id}
                className={`conference-grid__seat ${selectedIds.has(a.id) ? "conference-grid__seat--selected" : ""} ${isThinking ? "conference-grid__seat--thinking" : ""}`}
                title={a.displayName}
                onClick={(e) => onAgentClick(a, e.currentTarget, e)}
              >
                {isThinking && <ThinkingBubble size={bubbleSize} />}
                <PixelAvatar agentId={a.id} size={avatarSize} />
                <span className="conference-grid__name">{a.displayName}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
