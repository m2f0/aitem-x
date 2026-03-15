"use client";

import { useState, useCallback, useRef } from "react";
import type { Agent } from "@/lib/types";
import { ConferenceRoom } from "./rooms/ConferenceRoom";
import { WorkspaceGrid } from "./WorkspaceGrid";
import { CommandPopup } from "./CommandPopup";
import { SpeechBubbleOverlay } from "./SpeechBubbleOverlay";
import { useDashboardContext } from "./AgentsProvider";

export interface AgentResponse {
  text: string;
  agentName: string;
  timestamp: string;
  order: number;
  sideEffect?: string;
}

export interface ConversationMessage {
  role: "user" | "agent";
  text: string;
}

let responseCounter = 0;

interface StreamCallbacks {
  onChunk: (text: string) => void;
  onThinking: (text: string) => void;
  onStatus: (text: string) => void;
  onDone: (data: { agentName: string; fullText: string; sideEffect?: string }) => void;
  onError: (text: string) => void;
}

async function streamCommandToAgent(
  agentId: string,
  command: string,
  callbacks: StreamCallbacks
): Promise<void> {
  const res = await fetch("/api/agents/command", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentId, command }),
  });

  if (!res.ok) {
    callbacks.onError("Request failed");
    return;
  }

  const contentType = res.headers.get("content-type") ?? "";

  if (contentType.includes("text/event-stream")) {
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() ?? "";

      for (const block of lines) {
        const dataLine = block.trim();
        if (!dataLine.startsWith("data: ")) continue;
        try {
          const event = JSON.parse(dataLine.slice(6));
          if (event.type === "chunk") callbacks.onChunk(event.text);
          else if (event.type === "thinking") callbacks.onThinking(event.text);
          else if (event.type === "status") callbacks.onStatus(event.text);
          else if (event.type === "done") callbacks.onDone(event);
          else if (event.type === "error") callbacks.onError(event.text);
        } catch { /* skip malformed events */ }
      }
    }
  } else {
    const data = await res.json();
    callbacks.onDone({
      agentName: data.agentName,
      fullText: data.response,
      sideEffect: data.sideEffect,
    });
  }
}

export function MainContent() {
  const { agents, loading } = useDashboardContext();
  const workspaceAgents = agents.filter((a) => a.location !== "conference");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [popupAnchor, setPopupAnchor] = useState<DOMRect | null>(null);
  const [popupZIndex, setPopupZIndex] = useState(0);
  const [thinkingIds, setThinkingIds] = useState<Set<string>>(new Set());
  const [streamingIds, setStreamingIds] = useState<Set<string>>(new Set());
  const [thinkingTexts, setThinkingTexts] = useState<Map<string, string>>(new Map());
  const [agentResponses, setAgentResponses] = useState<Map<string, AgentResponse>>(new Map());
  const [conversations, setConversations] = useState<Map<string, ConversationMessage[]>>(new Map());
  const conversationsRef = useRef<Map<string, ConversationMessage[]>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);

  const dismissResponse = useCallback((agentId: string) => {
    setAgentResponses((prev) => {
      const next = new Map(prev);
      next.delete(agentId);
      return next;
    });
  }, []);

  const bringToFront = useCallback((agentId: string) => {
    setAgentResponses((prev) => {
      const entry = prev.get(agentId);
      if (!entry) return prev;
      return new Map(prev).set(agentId, { ...entry, order: ++responseCounter });
    });
  }, []);

  const reopenBubble = useCallback((agent: Agent) => {
    const msgs = conversationsRef.current.get(agent.id);
    if (!msgs || msgs.length === 0) return false;

    const lastAgentMsg = [...msgs].reverse().find((m) => m.role === "agent");
    setAgentResponses((prev) =>
      new Map(prev).set(agent.id, {
        text: lastAgentMsg?.text ?? "",
        agentName: agent.displayName,
        timestamp: new Date().toISOString(),
        order: ++responseCounter,
      })
    );
    return true;
  }, []);

  const handleAgentClick = useCallback(
    (agent: Agent, element: HTMLElement, e: React.MouseEvent) => {
      const rect = element.getBoundingClientRect();

      const openPopup = (rect: DOMRect) => {
        setPopupAnchor(rect);
        setPopupZIndex(1000 + (++responseCounter));
      };

      if (e.ctrlKey || e.metaKey) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(agent.id)) {
            next.delete(agent.id);
          } else {
            next.add(agent.id);
          }
          if (next.size > 0) openPopup(rect);
          else setPopupAnchor(null);
          return next;
        });
      } else {
        const hasConversation = (conversationsRef.current.get(agent.id)?.length ?? 0) > 0;
        const bubbleOpen = agentResponses.has(agent.id);

        if (bubbleOpen) {
          bringToFront(agent.id);
        } else if (hasConversation) {
          reopenBubble(agent);
          setSelectedIds(new Set());
          setPopupAnchor(null);
        } else if (selectedIds.has(agent.id) && selectedIds.size === 1) {
          setSelectedIds(new Set());
          setPopupAnchor(null);
        } else {
          setSelectedIds(new Set([agent.id]));
          openPopup(rect);
        }
      }
    },
    [selectedIds, agentResponses, bringToFront, reopenBubble]
  );

  const handleClosePopup = useCallback(() => {
    setSelectedIds(new Set());
    setPopupAnchor(null);
  }, []);

  const syncConversations = useCallback((agentId: string, msgs: ConversationMessage[]) => {
    conversationsRef.current.set(agentId, msgs);
    setConversations((prev) => new Map(prev).set(agentId, msgs));
  }, []);

  const sendToAgent = useCallback(
    (agentId: string, command: string) => {
      const current = conversationsRef.current.get(agentId) ?? [];
      const withUser = [...current, { role: "user" as const, text: command }];
      syncConversations(agentId, withUser);

      setThinkingIds((prev) => new Set(prev).add(agentId));

      const order = ++responseCounter;
      let streamedText = "";

      streamCommandToAgent(agentId, command, {
        onThinking(text) {
          setThinkingTexts((prev) => {
            const current = prev.get(agentId) ?? "";
            return new Map(prev).set(agentId, current + text);
          });
        },
        onStatus(text) {
          setThinkingTexts((prev) => new Map(prev).set(agentId, text));
        },
        onChunk(text) {
          streamedText += text;
          setThinkingIds((prev) => {
            const next = new Set(prev);
            next.delete(agentId);
            return next;
          });
          setThinkingTexts((prev) => {
            const next = new Map(prev);
            next.delete(agentId);
            return next;
          });
          setStreamingIds((prev) => new Set(prev).add(agentId));
          setAgentResponses((prev) => new Map(prev).set(agentId, {
            text: streamedText,
            agentName: agentId,
            timestamp: new Date().toISOString(),
            order,
          }));
          const latest = conversationsRef.current.get(agentId) ?? [];
          const hasAgentMsg = latest.length > 0 && latest[latest.length - 1].role === "agent";
          if (hasAgentMsg) {
            const updated = [...latest.slice(0, -1), { role: "agent" as const, text: streamedText }];
            syncConversations(agentId, updated);
          } else {
            syncConversations(agentId, [...latest, { role: "agent" as const, text: streamedText }]);
          }
        },
        onDone(data) {
          setThinkingIds((prev) => {
            const next = new Set(prev);
            next.delete(agentId);
            return next;
          });
          setStreamingIds((prev) => {
            const next = new Set(prev);
            next.delete(agentId);
            return next;
          });
          setThinkingTexts((prev) => {
            const next = new Map(prev);
            next.delete(agentId);
            return next;
          });
          const finalText = data.fullText || streamedText;
          setAgentResponses((prev) => new Map(prev).set(agentId, {
            text: finalText,
            agentName: data.agentName || agentId,
            timestamp: new Date().toISOString(),
            order,
            sideEffect: data.sideEffect,
          }));
          const latest = conversationsRef.current.get(agentId) ?? [];
          const hasAgentMsg = latest.length > 0 && latest[latest.length - 1].role === "agent";
          if (hasAgentMsg) {
            const updated = [...latest.slice(0, -1), { role: "agent" as const, text: finalText }];
            syncConversations(agentId, updated);
          } else {
            syncConversations(agentId, [...latest, { role: "agent" as const, text: finalText }]);
          }
        },
        onError(text) {
          setThinkingIds((prev) => {
            const next = new Set(prev);
            next.delete(agentId);
            return next;
          });
          setStreamingIds((prev) => {
            const next = new Set(prev);
            next.delete(agentId);
            return next;
          });
          setThinkingTexts((prev) => {
            const next = new Map(prev);
            next.delete(agentId);
            return next;
          });
          setAgentResponses((prev) => new Map(prev).set(agentId, {
            text: `Erro: ${text}`,
            agentName: agentId,
            timestamp: new Date().toISOString(),
            order,
          }));
        },
      }).catch(() => {
        setThinkingIds((prev) => {
          const next = new Set(prev);
          next.delete(agentId);
          return next;
        });
        setAgentResponses((prev) => new Map(prev).set(agentId, {
          text: "Erro: não foi possível processar o comando.",
          agentName: agentId,
          timestamp: new Date().toISOString(),
          order,
        }));
      });
    },
    [syncConversations]
  );

  const handleSendCommand = useCallback(
    (command: string, targetAgents: Agent[]) => {
      handleClosePopup();
      for (const agent of targetAgents) {
        sendToAgent(agent.id, command);
      }
    },
    [handleClosePopup, sendToAgent]
  );

  const handleReply = useCallback(
    (agentId: string, message: string) => {
      sendToAgent(agentId, message);
    },
    [sendToAgent]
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
        thinkingIds={thinkingIds}
        onAgentClick={handleAgentClick}
      />
      <WorkspaceGrid
        agents={workspaceAgents}
        selectedIds={selectedIds}
        thinkingIds={thinkingIds}
        onAgentClick={handleAgentClick}
      />
      {popupAnchor && selectedAgents.length > 0 && containerRect && (
        <CommandPopup
          agents={selectedAgents}
          anchorRect={popupAnchor}
          containerRect={containerRect}
          onSend={handleSendCommand}
          onClose={handleClosePopup}
          zIndex={popupZIndex}
        />
      )}
      <SpeechBubbleOverlay
        responses={agentResponses}
        conversations={conversations}
        thinkingIds={thinkingIds}
        streamingIds={streamingIds}
        thinkingTexts={thinkingTexts}
        onDismiss={dismissResponse}
        onReply={handleReply}
        onFocus={bringToFront}
      />
    </div>
  );
}
