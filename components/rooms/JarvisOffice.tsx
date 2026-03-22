"use client";

import type { Agent } from "@/lib/types";
import type { AgentStats } from "../MainContent";
import { PixelAvatar } from "../PixelAvatar";
import { ThinkingBubble } from "../ThinkingBubble";

const OFFICE_ACTIVITIES: Record<string, string> = {
  "bmad-master": "🎯 Orquestrando workflows",
  architect: "📐 Projetando arquitetura",
  dev: "💻 Deep coding",
  tea: "🔬 Executando testes",
  "bmad-builder": "🔧 Construindo módulos",
  "game-dev": "🎮 Implementando features",
  "game-architect": "🏗️ Estruturando sistemas",
};

function getActivity(agentId: string): string {
  return OFFICE_ACTIVITIES[agentId] ?? "💻 Trabalhando";
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function formatCollaboration(agents: Agent[]): string | null {
  if (agents.length < 2) return null;
  const names = agents.map((a) => a.displayName);
  if (names.length === 2) return `${names[0]} e ${names[1]} em pair programming`;
  return `${names.length} agentes em sessão colaborativa`;
}

interface JarvisOfficeProps {
  agents: Agent[];
  selectedIds: Set<string>;
  thinkingIds: Set<string>;
  arrivingIds: Set<string>;
  agentStats: Map<string, AgentStats>;
  onAgentClick: (agent: Agent, element: HTMLElement, e: React.MouseEvent) => void;
  onAgentContextMenu?: (agent: Agent, e: React.MouseEvent) => void;
  onEgg?: (eggId: string) => void;
}

export function JarvisOffice({
  agents,
  selectedIds,
  thinkingIds,
  arrivingIds,
  agentStats,
  onAgentClick,
  onAgentContextMenu,
  onEgg,
}: JarvisOfficeProps) {
  const inRoom = agents.filter((a) => a.location === "office");
  const count = inRoom.length;

  if (count === 0) return null;

  const collaboration = formatCollaboration(inRoom);

  return (
    <div className="room room--office">
      <h3 className="room__title">
        JARVIS OFFICE
        <span className="room__agent-count"> ({count})</span>
      </h3>
      {collaboration && (
        <div className="room__interaction-banner room__interaction-banner--office">
          <span className="room__interaction-icon">⚡</span>
          <span className="room__interaction-text">{collaboration}</span>
        </div>
      )}
      <div className="room__content">
        <div className="room__scene room__scene--office">
          <div className="room__furniture room__furniture--office">
            <div className="room__desk room__desk--triple" onClick={() => onEgg?.("desk")}>
              <div className="room__monitor" onClick={(e) => { e.stopPropagation(); onEgg?.("monitor"); }} />
              <div className="room__monitor" onClick={(e) => { e.stopPropagation(); onEgg?.("monitor"); }} />
              <div className="room__monitor" onClick={(e) => { e.stopPropagation(); onEgg?.("monitor"); }} />
            </div>
            <div className="room__server" onClick={() => onEgg?.("server")} />
          </div>
          <div className="office-grid" data-count={count}>
            {inRoom.map((a) => {
              const isThinking = thinkingIds.has(a.id);
              const isArriving = arrivingIds.has(a.id);
              const stats = agentStats.get(a.id);
              const hasStats = stats && stats.messages > 0;
              return (
                <div
                  key={a.id}
                  data-agent-id={a.id}
                  className={`office-grid__seat ${selectedIds.has(a.id) ? "office-grid__seat--selected" : ""} ${isThinking ? "office-grid__seat--thinking" : ""} ${isArriving ? "agent-arriving" : ""}`}
                  title={a.displayName}
                  onClick={(e) => onAgentClick(a, e.currentTarget, e)}
                  onContextMenu={(e) => { e.preventDefault(); onAgentContextMenu?.(a, e); }}
                >
                  {hasStats && (
                    <>
                      <span className="office-grid__stat office-grid__stat--msgs" title="Mensagens">
                        {stats.messages}
                      </span>
                      <span className="office-grid__stat office-grid__stat--tokens" title={`In: ${stats.tokensIn} / Out: ${stats.tokensOut}`}>
                        {formatTokens(stats.tokensIn)}/{formatTokens(stats.tokensOut)}
                      </span>
                    </>
                  )}
                  {isThinking && <ThinkingBubble size="sm" />}
                  <PixelAvatar agentId={a.id} sizeVar="room" animation={isThinking ? "thinking" : "typing"} />
                  <span className="office-grid__name">{a.displayName}</span>
                  <span className="office-grid__activity">{getActivity(a.id)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
