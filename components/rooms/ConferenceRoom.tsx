"use client";

import type { Agent } from "@/lib/types";
import type { AgentStats } from "../MainContent";
import { PixelAvatar } from "../PixelAvatar";
import { ThinkingBubble } from "../ThinkingBubble";
import { useDashboardContext } from "../AgentsProvider";

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

interface ConferenceRoomProps {
  agents: Agent[];
  selectedIds: Set<string>;
  thinkingIds: Set<string>;
  arrivingIds: Set<string>;
  agentStats: Map<string, AgentStats>;
  onAgentClick: (agent: Agent, element: HTMLElement, e: React.MouseEvent) => void;
  onAgentContextMenu?: (agent: Agent, e: React.MouseEvent) => void;
}

export function ConferenceRoom({
  agents,
  selectedIds,
  thinkingIds,
  arrivingIds,
  agentStats,
  onAgentClick,
  onAgentContextMenu,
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
            const isArriving = arrivingIds.has(a.id);
            const stats = agentStats.get(a.id);
            const hasStats = stats && stats.messages > 0;
            return (
              <div
                key={a.id}
                data-agent-id={a.id}
                className={`conference-grid__seat ${selectedIds.has(a.id) ? "conference-grid__seat--selected" : ""} ${isThinking ? "conference-grid__seat--thinking" : ""} ${isArriving ? "agent-arriving" : ""}`}
                title={a.displayName}
                onClick={(e) => onAgentClick(a, e.currentTarget, e)}
                onContextMenu={(e) => { e.preventDefault(); onAgentContextMenu?.(a, e); }}
              >
                {hasStats && (
                  <>
                    <span className="conference-grid__stat conference-grid__stat--msgs" title="Mensagens">
                      {stats.messages}
                    </span>
                    <span className="conference-grid__stat conference-grid__stat--tokens" title={`In: ${stats.tokensIn} / Out: ${stats.tokensOut}`}>
                      {formatTokens(stats.tokensIn)}/{formatTokens(stats.tokensOut)}
                    </span>
                  </>
                )}
                {isThinking && <ThinkingBubble size={bubbleSize} />}
                <PixelAvatar agentId={a.id} size={avatarSize} animation={isThinking ? "thinking" : "idle"} />
                <span className="conference-grid__name">{a.displayName}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
