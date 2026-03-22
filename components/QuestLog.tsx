"use client";

import { useMemo } from "react";
import type { Agent } from "@/lib/types";
import type { AgentStats } from "./MainContent";
import type { ConversationMessage } from "@/lib/memory/types";
import { PixelAvatar } from "./PixelAvatar";

type QuestStatus = "active" | "complete" | "idle";

interface Quest {
  agentId: string;
  agentName: string;
  status: QuestStatus;
  messageCount: number;
  lastMessage: string;
  tokensUsed: number;
}

interface QuestLogProps {
  agents: Agent[];
  conversations: Map<string, ConversationMessage[]>;
  thinkingIds: Set<string>;
  streamingIds: Set<string>;
  agentStats: Map<string, AgentStats>;
  onClose: () => void;
}

const STATUS_ICON: Record<QuestStatus, string> = {
  active: "▶",
  complete: "✦",
  idle: "○",
};

const STATUS_LABEL: Record<QuestStatus, string> = {
  active: "EM ANDAMENTO",
  complete: "COMPLETA",
  idle: "DISPONÍVEL",
};

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + "…";
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function QuestLog({
  agents,
  conversations,
  thinkingIds,
  streamingIds,
  agentStats,
  onClose,
}: QuestLogProps) {
  const quests = useMemo(() => {
    const result: Quest[] = [];

    for (const agent of agents) {
      const msgs = conversations.get(agent.id);
      const stats = agentStats.get(agent.id);
      const isActive = thinkingIds.has(agent.id) || streamingIds.has(agent.id);
      const hasMessages = msgs && msgs.length > 0;

      if (!hasMessages && !isActive) continue;

      const lastAgentMsg = msgs
        ? [...msgs].reverse().find((m) => m.role === "agent")
        : undefined;
      const lastUserMsg = msgs
        ? [...msgs].reverse().find((m) => m.role === "user")
        : undefined;

      let status: QuestStatus = "idle";
      if (isActive) status = "active";
      else if (hasMessages) status = "complete";

      result.push({
        agentId: agent.id,
        agentName: agent.displayName,
        status,
        messageCount: msgs?.length ?? 0,
        lastMessage: lastAgentMsg?.text
          ? truncate(lastAgentMsg.text.replace(/[#*_`\n]/g, " ").trim(), 80)
          : lastUserMsg?.text
            ? `Você: ${truncate(lastUserMsg.text, 70)}`
            : "",
        tokensUsed: stats ? stats.tokensIn + stats.tokensOut : 0,
      });
    }

    result.sort((a, b) => {
      const order: Record<QuestStatus, number> = { active: 0, complete: 1, idle: 2 };
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return b.messageCount - a.messageCount;
    });

    return result;
  }, [agents, conversations, thinkingIds, streamingIds, agentStats]);

  const activeCount = quests.filter((q) => q.status === "active").length;
  const completeCount = quests.filter((q) => q.status === "complete").length;

  return (
    <div className="quest-log">
      <div className="quest-log__header">
        <span className="quest-log__title">QUEST LOG</span>
        <button className="quest-log__close" onClick={onClose}>✕</button>
      </div>
      <div className="quest-log__summary">
        <span className="quest-log__stat quest-log__stat--active">
          ▶ {activeCount} ativas
        </span>
        <span className="quest-log__stat quest-log__stat--complete">
          ✦ {completeCount} completas
        </span>
        <span className="quest-log__stat quest-log__stat--total">
          {quests.length} total
        </span>
      </div>
      <div className="quest-log__list">
        {quests.length === 0 ? (
          <div className="quest-log__empty">
            Nenhuma quest iniciada.<br />
            Fale com um agente para começar!
          </div>
        ) : (
          quests.map((quest) => (
            <div
              key={quest.agentId}
              className={`quest-item quest-item--${quest.status}`}
            >
              <div className="quest-item__icon">
                <PixelAvatar agentId={quest.agentId} sizeVar="mini" animation="none" />
              </div>
              <div className="quest-item__content">
                <div className="quest-item__top">
                  <span className="quest-item__name">{quest.agentName}</span>
                  <span className={`quest-item__status quest-item__status--${quest.status}`}>
                    {STATUS_ICON[quest.status]} {STATUS_LABEL[quest.status]}
                  </span>
                </div>
                {quest.lastMessage && (
                  <div className="quest-item__preview">{quest.lastMessage}</div>
                )}
                <div className="quest-item__meta">
                  <span>{quest.messageCount} msgs</span>
                  {quest.tokensUsed > 0 && (
                    <span>{formatTokens(quest.tokensUsed)} tokens</span>
                  )}
                </div>
              </div>
              {quest.status === "active" && (
                <div className="quest-item__pulse" />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
