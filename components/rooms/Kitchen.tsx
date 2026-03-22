"use client";

import type { Agent } from "@/lib/types";
import type { AgentStats } from "../MainContent";
import { PixelAvatar } from "../PixelAvatar";
import { ThinkingBubble } from "../ThinkingBubble";

const KITCHEN_ACTIVITIES: Record<string, string> = {
  analyst: "☕ Analisando tendências",
  "ux-designer": "🎨 Sketching na pausa",
  pm: "📋 Revisando backlog",
  sm: "🗓️ Planejando sprint",
  "tech-writer": "📝 Anotando ideias",
};

function getActivity(agentId: string): string {
  return KITCHEN_ACTIVITIES[agentId] ?? "☕ Pausa";
}

function formatInteraction(agents: Agent[]): string | null {
  if (agents.length < 2) return null;
  const names = agents.map((a) => a.displayName);
  if (names.length === 2) return `${names[0]} e ${names[1]} estão conversando`;
  const last = names.pop();
  return `${names.join(", ")} e ${last} estão colaborando`;
}

interface KitchenProps {
  agents: Agent[];
  selectedIds: Set<string>;
  thinkingIds: Set<string>;
  arrivingIds: Set<string>;
  agentStats: Map<string, AgentStats>;
  onAgentClick: (agent: Agent, element: HTMLElement, e: React.MouseEvent) => void;
  onAgentContextMenu?: (agent: Agent, e: React.MouseEvent) => void;
  onEgg?: (eggId: string) => void;
}

export function Kitchen({
  agents,
  selectedIds,
  thinkingIds,
  arrivingIds,
  agentStats,
  onAgentClick,
  onAgentContextMenu,
  onEgg,
}: KitchenProps) {
  const inRoom = agents.filter((a) => a.location === "kitchen");
  const count = inRoom.length;

  if (count === 0) return null;

  const interaction = formatInteraction(inRoom);

  return (
    <div className="room room--kitchen">
      <h3 className="room__title">
        KITCHEN
        <span className="room__agent-count"> ({count})</span>
      </h3>
      {interaction && (
        <div className="room__interaction-banner">
          <span className="room__interaction-icon">💬</span>
          <span className="room__interaction-text">{interaction}</span>
        </div>
      )}
      <div className="room__content">
        <div className="room__scene room__scene--kitchen">
          <div className="room__furniture room__furniture--kitchen">
            <div className="room__counter" onClick={() => onEgg?.("counter")}>
              <div className="room__counter-top" />
            </div>
            <div className="room__fridge" onClick={() => onEgg?.("fridge")} />
            <div className="room__coffee-machine" onClick={() => onEgg?.("coffee")} />
          </div>
          <div className="kitchen-grid" data-count={count}>
            {inRoom.map((a) => {
              const isThinking = thinkingIds.has(a.id);
              const isArriving = arrivingIds.has(a.id);
              const stats = agentStats.get(a.id);
              const hasStats = stats && stats.messages > 0;
              return (
                <div
                  key={a.id}
                  data-agent-id={a.id}
                  className={`kitchen-grid__seat ${selectedIds.has(a.id) ? "kitchen-grid__seat--selected" : ""} ${isThinking ? "kitchen-grid__seat--thinking" : ""} ${isArriving ? "agent-arriving" : ""}`}
                  title={a.displayName}
                  onClick={(e) => onAgentClick(a, e.currentTarget, e)}
                  onContextMenu={(e) => { e.preventDefault(); onAgentContextMenu?.(a, e); }}
                >
                  {hasStats && (
                    <span className="kitchen-grid__stat" title={`${stats.messages} msgs`}>
                      {stats.messages}
                    </span>
                  )}
                  {isThinking && <ThinkingBubble size="sm" />}
                  <PixelAvatar agentId={a.id} sizeVar="room" animation={isThinking ? "thinking" : "sipping"} />
                  <span className="kitchen-grid__name">{a.displayName}</span>
                  <span className="kitchen-grid__activity">{getActivity(a.id)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
