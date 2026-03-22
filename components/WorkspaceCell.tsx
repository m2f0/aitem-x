"use client";

import { useMemo } from "react";
import type { Agent } from "@/lib/types";
import type { AgentStats } from "./MainContent";
import { PixelAvatar } from "./PixelAvatar";
import { ThinkingBubble } from "./ThinkingBubble";
import { WorkspaceProps } from "./WorkspaceProps";
import { getTopPairForAgent, type SynergyLevel } from "@/lib/synergy";

const MODULE_COLORS: Record<string, string> = {
  core: "#9b59b6",
  bmm: "#3498db",
  bmgd: "#e74c3c",
  bmb: "#f39c12",
};

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

interface WorkspaceCellProps {
  agent: Agent;
  selected?: boolean;
  thinking?: boolean;
  arriving?: boolean;
  stats?: AgentStats;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onContextMenu?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

export function WorkspaceCell({
  agent,
  selected,
  thinking,
  arriving,
  stats,
  onClick,
  onContextMenu,
}: WorkspaceCellProps) {
  const hasProblem = agent.status === "offline";
  const borderColor = selected
    ? "var(--color-border)"
    : MODULE_COLORS[agent.module] ?? "var(--color-border-muted)";

  const hasStats = stats && stats.messages > 0;

  const topSynergy = useMemo(() => getTopPairForAgent(agent.id), [agent.id]);

  const LEVEL_ICONS: Record<SynergyLevel, string> = {
    none: "", weak: "◇", medium: "◆", strong: "★",
  };

  return (
    <div
      data-agent-id={agent.id}
      className={`workspace-cell ${selected ? "workspace-cell--selected" : ""} ${thinking ? "workspace-cell--thinking" : ""} ${arriving ? "agent-arriving" : ""}`}
      style={{ borderColor }}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      {hasProblem && <span className="workspace-cell__badge">✕</span>}
      {agent.status === "working" && (
        <span className="workspace-cell__indicator workspace-cell__indicator--active" />
      )}
      {hasStats && (
        <>
          <span className="workspace-cell__stat workspace-cell__stat--msgs" title="Mensagens">
            {stats.messages}
          </span>
          <span className="workspace-cell__stat workspace-cell__stat--tokens" title={`In: ${stats.tokensIn} / Out: ${stats.tokensOut}`}>
            {formatTokens(stats.tokensIn)}/{formatTokens(stats.tokensOut)}
          </span>
        </>
      )}
      <span className={`workspace-cell__avatar ${thinking ? "workspace-cell__avatar--thinking" : ""}`}>
        {thinking && <ThinkingBubble />}
        <PixelAvatar agentId={agent.id} sizeVar="workspace" animation={thinking ? "thinking" : "idle"} />
      </span>
      <span className="workspace-cell__name">{agent.displayName}</span>
      <span className="workspace-cell__role">{agent.module.toUpperCase()}</span>
      {topSynergy && topSynergy.level !== "none" && (
        <span
          className={`workspace-cell__synergy workspace-cell__synergy--${topSynergy.level}`}
          title={`Sinergia com ${topSynergy.partnerId}: ${Math.round(topSynergy.score)} pts`}
        >
          {LEVEL_ICONS[topSynergy.level]} {topSynergy.partnerId}
        </span>
      )}
      <div className="workspace-cell__desk">
        <WorkspaceProps agentId={agent.id} />
      </div>
    </div>
  );
}
