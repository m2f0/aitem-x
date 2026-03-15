"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import type { Agent } from "@/lib/types";
import { ConferenceRoom } from "./rooms/ConferenceRoom";
import { Kitchen } from "./rooms/Kitchen";
import { JarvisOffice } from "./rooms/JarvisOffice";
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

export interface AgentStats {
  messages: number;
  tokensIn: number;
  tokensOut: number;
}

let responseCounter = 0;

interface StreamCallbacks {
  onChunk: (text: string) => void;
  onThinking: (text: string) => void;
  onStatus: (text: string) => void;
  onDone: (data: { agentName: string; fullText: string; sideEffect?: string; tokensIn?: number; tokensOut?: number }) => void;
  onError: (text: string) => void;
}

async function streamCommandToAgent(
  agentId: string,
  command: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch("/api/agents/command", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentId, command }),
    signal,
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

    try {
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
    } catch (err) {
      if (signal?.aborted) return;
      throw err;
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
  const workspaceAgents = agents.filter((a) => a.location === "workspace");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [popupAnchor, setPopupAnchor] = useState<DOMRect | null>(null);
  const [popupZIndex, setPopupZIndex] = useState(0);
  const [thinkingIds, setThinkingIds] = useState<Set<string>>(new Set());
  const [streamingIds, setStreamingIds] = useState<Set<string>>(new Set());
  const [thinkingTexts, setThinkingTexts] = useState<Map<string, string>>(new Map());
  const [agentResponses, setAgentResponses] = useState<Map<string, AgentResponse>>(new Map());
  const [conversations, setConversations] = useState<Map<string, ConversationMessage[]>>(new Map());
  const conversationsRef = useRef<Map<string, ConversationMessage[]>>(new Map());
  const [agentStats, setAgentStats] = useState<Map<string, AgentStats>>(new Map());
  const agentStatsRef = useRef<Map<string, AgentStats>>(new Map());
  const abortControllers = useRef<Map<string, AbortController>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;

    fetch("/api/memory?action=conversations")
      .then((r) => r.json())
      .then((data) => {
        if (!data.conversations) return;
        const entries = Object.entries(data.conversations) as [string, ConversationMessage[]][];
        for (const [agentId, msgs] of entries) {
          if (msgs.length > 0) {
            conversationsRef.current.set(agentId, msgs);
          }
        }
        if (entries.length > 0) {
          setConversations(new Map(conversationsRef.current));
        }
      })
      .catch(() => {});

    fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "init-project", projectName: "AITeam" }),
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const convs = conversationsRef.current;
      if (convs.size === 0) return;
      const payload: Record<string, ConversationMessage[]> = {};
      for (const [id, msgs] of convs.entries()) {
        if (msgs.length > 0) payload[id] = msgs;
      }
      if (Object.keys(payload).length === 0) return;
      fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save-conversations", conversations: payload }),
      }).catch(() => {});
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleBeforeUnload = () => {
      const convs = conversationsRef.current;
      if (convs.size === 0) return;
      const payload: Record<string, ConversationMessage[]> = {};
      for (const [id, msgs] of convs.entries()) {
        if (msgs.length > 0) payload[id] = msgs;
      }
      if (Object.keys(payload).length === 0) return;
      navigator.sendBeacon(
        "/api/memory",
        new Blob(
          [JSON.stringify({ action: "save-conversations", conversations: payload })],
          { type: "application/json" }
        )
      );
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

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

  const openEmptyBubble = useCallback((agent: Agent) => {
    setAgentResponses((prev) =>
      new Map(prev).set(agent.id, {
        text: "",
        agentName: agent.displayName,
        timestamp: new Date().toISOString(),
        order: ++responseCounter,
      })
    );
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
        } else {
          openEmptyBubble(agent);
          setSelectedIds(new Set());
          setPopupAnchor(null);
        }
      }
    },
    [selectedIds, agentResponses, bringToFront, reopenBubble, openEmptyBubble]
  );

  const handleClosePopup = useCallback(() => {
    setSelectedIds(new Set());
    setPopupAnchor(null);
  }, []);

  const syncConversations = useCallback((agentId: string, msgs: ConversationMessage[]) => {
    conversationsRef.current.set(agentId, msgs);
    setConversations((prev) => new Map(prev).set(agentId, msgs));
  }, []);

  const setStats = useCallback((agentId: string, stats: AgentStats) => {
    agentStatsRef.current.set(agentId, stats);
    setAgentStats(new Map(agentStatsRef.current));
  }, []);

  const estimateTokens = (text: string) => Math.max(1, Math.ceil(text.length / 4));

  const stopAgent = useCallback((agentId: string) => {
    const controller = abortControllers.current.get(agentId);
    if (controller) {
      controller.abort();
      abortControllers.current.delete(agentId);
    }
    setThinkingIds((prev) => { const n = new Set(prev); n.delete(agentId); return n; });
    setStreamingIds((prev) => { const n = new Set(prev); n.delete(agentId); return n; });
    setThinkingTexts((prev) => { const n = new Map(prev); n.delete(agentId); return n; });
  }, []);

  const sendToAgent = useCallback(
    (agentId: string, command: string) => {
      const prevController = abortControllers.current.get(agentId);
      if (prevController) prevController.abort();

      const controller = new AbortController();
      abortControllers.current.set(agentId, controller);

      const current = conversationsRef.current.get(agentId) ?? [];
      const withUser = [...current, { role: "user" as const, text: command }];
      syncConversations(agentId, withUser);

      const prev = agentStatsRef.current.get(agentId) ?? { messages: 0, tokensIn: 0, tokensOut: 0 };
      const baseTokensIn = prev.tokensIn + estimateTokens(command);
      const baseTokensOut = prev.tokensOut;
      const baseMessages = prev.messages + 1;
      setStats(agentId, { messages: baseMessages, tokensIn: baseTokensIn, tokensOut: baseTokensOut });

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
          setStats(agentId, {
            messages: baseMessages,
            tokensIn: baseTokensIn,
            tokensOut: baseTokensOut + estimateTokens(streamedText),
          });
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
          const finalTokensOut = (data.tokensOut && data.tokensOut > 0) ? data.tokensOut : estimateTokens(finalText);
          const finalTokensIn = (data.tokensIn && data.tokensIn > 0) ? data.tokensIn : baseTokensIn;
          setStats(agentId, { messages: baseMessages + 1, tokensIn: finalTokensIn, tokensOut: baseTokensOut + finalTokensOut });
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
      }, controller.signal).catch((err) => {
        if (controller.signal.aborted) return;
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
        setAgentResponses((prev) => new Map(prev).set(agentId, {
          text: `Erro: ${err instanceof Error ? err.message : "não foi possível processar o comando."}`,
          agentName: agentId,
          timestamp: new Date().toISOString(),
          order,
        }));
      }).finally(() => {
        abortControllers.current.delete(agentId);
      });
    },
    [syncConversations, setStats]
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
        agentStats={agentStats}
        onAgentClick={handleAgentClick}
      />
      <div className="rooms-row">
        <JarvisOffice
          agents={agents}
          selectedIds={selectedIds}
          thinkingIds={thinkingIds}
          agentStats={agentStats}
          onAgentClick={handleAgentClick}
        />
        <Kitchen
          agents={agents}
          selectedIds={selectedIds}
          thinkingIds={thinkingIds}
          agentStats={agentStats}
          onAgentClick={handleAgentClick}
        />
      </div>
      <WorkspaceGrid
        agents={workspaceAgents}
        selectedIds={selectedIds}
        thinkingIds={thinkingIds}
        agentStats={agentStats}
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
        onStop={stopAgent}
      />
    </div>
  );
}
