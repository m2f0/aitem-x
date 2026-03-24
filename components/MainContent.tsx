"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import type { Agent } from "@/lib/types";
import { ConferenceRoom } from "./rooms/ConferenceRoom";
import { Kitchen } from "./rooms/Kitchen";
import { JarvisOffice } from "./rooms/JarvisOffice";
import { WorkspaceGrid } from "./WorkspaceGrid";
import { ViewToggle } from "./ViewToggle";

const Scene3D = dynamic(() => import("./scene/Scene3D").then((m) => ({ default: m.Scene3D })), {
  ssr: false,
  loading: () => <div className="scene-3d-loading">LOADING 3D...</div>,
});
import { CommandPopup } from "./CommandPopup";
import { ChatDrawer } from "./ChatDrawer";
import { Sidebar } from "./Sidebar";
import { SpeechBubbleOverlay } from "./SpeechBubbleOverlay";
import { AgentContextMenu, type StructuredMenuItem } from "./AgentContextMenu";
import { EventToast, type ToastEvent } from "./EventToast";
import { RoomTransition, type TransitionEvent } from "./RoomTransition";
import { QuestLog } from "./QuestLog";
import { useEggTrigger } from "./Layout";
import { useModelSelection } from "./ModelBar";
import { useDashboardContext } from "./AgentsProvider";
import { useFilterContext } from "./FilterContext";
import { playSound } from "@/lib/sound";
import { recordInteraction, recordCoLocation } from "@/lib/synergy";
import { parseMultiAgentResponse } from "@/lib/parseMultiAgentResponse";
import type { Location } from "@/lib/types";
import type { ConversationMessage } from "@/lib/memory/types";

const ROOM_LABELS: Record<Location, string> = {
  conference: "Conference",
  office: "Jarvis Office",
  kitchen: "Kitchen",
  workspace: "Workspace",
};

export interface AgentResponse {
  text: string;
  agentName: string;
  timestamp: string;
  order: number;
  sideEffect?: string;
}

export type { ConversationMessage } from "@/lib/memory/types";

export interface AgentStats {
  messages: number;
  tokensIn: number;
  tokensOut: number;
}

interface RecoverData {
  agentId: string;
  messages: ConversationMessage[];
  chatId?: string;
}

let responseCounter = 0;

interface ToolCallEvent {
  subtype: string;
  callId: string;
  tool: string;
  summary: string;
  detail?: string;
  exitCode?: number;
}

interface StreamCallbacks {
  onChunk: (text: string) => void;
  onThinking: (text: string) => void;
  onStatus: (text: string) => void;
  onDone: (data: { agentName: string; fullText: string; sideEffect?: string; tokensIn?: number; tokensOut?: number }) => void;
  onError: (text: string) => void;
  onToolCall?: (data: ToolCallEvent) => void;
}

async function streamCommandToAgent(
  agentId: string,
  command: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
  modelId?: string,
  recovering?: boolean,
  recoverySnapshot?: ConversationMessage[]
): Promise<void> {
  const res = await fetch("/api/agents/command", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agentId,
      command,
      modelId: modelId || undefined,
      ...(recovering ? { recovering: true, recoverySnapshot } : {}),
    }),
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
            else if (event.type === "tool_call") callbacks.onToolCall?.(event as ToolCallEvent);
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
  const { agents, loading, session, clearWorkflow } = useDashboardContext();
  const { filteredAgents } = useFilterContext();
  const workspaceAgents = filteredAgents.filter((a) => a.location === "workspace");
  const triggerEgg = useEggTrigger();
  const { modelId } = useModelSelection();

  const [viewMode, setViewMode] = useState<"2d" | "3d">(() => {
    if (typeof window === "undefined") return "2d";
    return (localStorage.getItem("aiteam-view-mode") as "2d" | "3d") || "2d";
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [drawerAgentId, setDrawerAgentId] = useState<string | null>(null);
  const [popupAnchor, setPopupAnchor] = useState<DOMRect | null>(null);
  const [popupZIndex, setPopupZIndex] = useState(0);
  const [thinkingIds, setThinkingIds] = useState<Set<string>>(new Set());
  const [streamingIds, setStreamingIds] = useState<Set<string>>(new Set());
  const [thinkingTexts, setThinkingTexts] = useState<Map<string, string>>(new Map());
  const [agentResponses, setAgentResponses] = useState<Map<string, AgentResponse>>(new Map());
  const [conversations, setConversations] = useState<Map<string, ConversationMessage[]>>(new Map());
  const conversationsRef = useRef<Map<string, ConversationMessage[]>>(new Map());
  const dirtyAgentsRef = useRef<Set<string>>(new Set());
  const [agentStats, setAgentStats] = useState<Map<string, AgentStats>>(new Map());
  const agentStatsRef = useRef<Map<string, AgentStats>>(new Map());
  const abortControllers = useRef<Map<string, AbortController>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const loadedRef = useRef(false);
  const openBubbleIds = useRef<Set<string>>(new Set());
  const pendingRecoverRef = useRef<RecoverData | null>(null);
  const [toasts, setToasts] = useState<ToastEvent[]>([]);
  const toastIdRef = useRef(0);

  const [transitions, setTransitions] = useState<TransitionEvent[]>([]);
  const [arrivingIds, setArrivingIds] = useState<Set<string>>(new Set());
  const [questLogOpen, setQuestLogOpen] = useState(false);
  const prevLocationsRef = useRef<Map<string, Location>>(new Map());
  const transitionIdRef = useRef(0);

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState<{ agent: Agent; x: number; y: number } | null>(null);
  const [agentMenus, setAgentMenus] = useState<Record<string, StructuredMenuItem[]>>({});

  useEffect(() => {
    fetch("/api/agents/menus")
      .then((r) => r.json())
      .then((data) => { if (data.menus) setAgentMenus(data.menus); })
      .catch(() => {});
  }, []);

  const handleAgentContextMenu = useCallback(
    (agent: Agent, e: React.MouseEvent) => {
      e.preventDefault();
      setCtxMenu({ agent, x: e.clientX, y: e.clientY });
    },
    []
  );

  useEffect(() => {
    localStorage.setItem("aiteam-view-mode", viewMode);
  }, [viewMode]);

  const [viewFading, setViewFading] = useState(false);

  const handleViewToggle = useCallback(() => {
    playSound("click");
    setViewFading(true);
    setTimeout(() => {
      setViewMode((prev) => (prev === "2d" ? "3d" : "2d"));
      setViewFading(false);
    }, 180);
  }, []);

  const addToast = useCallback((text: string, type: ToastEvent["type"] = "info", agentId?: string) => {
    const id = `toast-${++toastIdRef.current}`;
    setToasts((prev) => [...prev.slice(-4), { id, text, type, agentId }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissTransition = useCallback((id: string) => {
    setTransitions((prev) => prev.filter((t) => t.id !== id));
  }, []);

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
      const dirty = dirtyAgentsRef.current;
      if (dirty.size === 0) return;
      const convs = conversationsRef.current;
      const payload: Record<string, ConversationMessage[]> = {};
      for (const id of dirty) {
        const msgs = convs.get(id);
        if (msgs && msgs.length > 0) payload[id] = msgs;
      }
      dirty.clear();
      if (Object.keys(payload).length === 0) return;
      fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save-conversations", conversations: payload, modelId: modelId || undefined }),
      }).catch(() => {});
    }, 30_000);
    return () => clearInterval(interval);
  }, [modelId]);

  const modelIdRef = useRef(modelId);
  useEffect(() => { modelIdRef.current = modelId; }, [modelId]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      const dirty = dirtyAgentsRef.current;
      if (dirty.size === 0) return;
      const convs = conversationsRef.current;
      const payload: Record<string, ConversationMessage[]> = {};
      for (const id of dirty) {
        const msgs = convs.get(id);
        if (msgs && msgs.length > 0) payload[id] = msgs;
      }
      if (Object.keys(payload).length === 0) return;
      navigator.sendBeacon(
        "/api/memory",
        new Blob(
          [JSON.stringify({ action: "save-conversations", conversations: payload, modelId: modelIdRef.current || undefined })],
          { type: "application/json" }
        )
      );
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    const interval = setInterval(async () => {
      for (const agentId of openBubbleIds.current) {
        const messages = conversationsRef.current.get(agentId);
        if (messages && messages.length > 0) {
          const nonInternal = messages.filter((m) => !m.internal);
          await fetch("/api/memory/checkpoint", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ agentId, messages: nonInternal, modelId: modelIdRef.current || undefined }),
          }).catch(() => {});
        }
      }
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handler = () => {
      for (const agentId of openBubbleIds.current) {
        const messages = conversationsRef.current.get(agentId);
        if (messages && messages.length > 0) {
          navigator.sendBeacon(
            "/api/memory/checkpoint",
            new Blob(
              [JSON.stringify({ agentId, messages: messages.filter((m) => !m.internal), modelId: modelIdRef.current || undefined })],
              { type: "application/json" }
            )
          );
        }
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  // Periodic memory compaction (every 10 min)
  useEffect(() => {
    const COMPACT_INTERVAL = 10 * 60_000;
    let timer: ReturnType<typeof setTimeout>;

    const runCompact = () => {
      fetch("/api/memory/compact", { method: "POST" })
        .then((r) => r.json())
        .then((result) => {
          if (result.timestamp) {
            console.log("[memory-compact]", result);
          }
        })
        .catch(() => {});
    };

    // Check if compaction is needed on mount
    fetch("/api/memory/compact")
      .then((r) => r.json())
      .then((data) => {
        const last = data.lastCompaction?.timestamp;
        const elapsed = last ? Date.now() - new Date(last).getTime() : Infinity;
        if (elapsed > COMPACT_INTERVAL) runCompact();
      })
      .catch(() => {});

    timer = setInterval(runCompact, COMPACT_INTERVAL);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (filteredAgents.length === 0) return;
    const prev = prevLocationsRef.current;
    const newTransitions: TransitionEvent[] = [];

    for (const agent of filteredAgents) {
      const prevLoc = prev.get(agent.id);
      if (prevLoc && prevLoc !== agent.location) {
        newTransitions.push({
          id: `trans-${++transitionIdRef.current}`,
          agentId: agent.id,
          agentName: agent.displayName,
          from: prevLoc,
          to: agent.location,
          timestamp: Date.now(),
        });
      }
      prev.set(agent.id, agent.location);
    }

    if (newTransitions.length > 0) {
      playSound("notification");
      setTransitions((p) => [...p.slice(-3), ...newTransitions]);
      for (const t of newTransitions) {
        addToast(
          `${t.agentName}: ${ROOM_LABELS[t.from]} → ${ROOM_LABELS[t.to]}`,
          "info",
          t.agentId
        );
      }
      const arrivedIds = new Set(newTransitions.map((t) => t.agentId));
      setArrivingIds(arrivedIds);
      setTimeout(() => setArrivingIds(new Set()), 2000);
    }

    const rooms = new Map<Location, string[]>();
    for (const a of filteredAgents) {
      const list = rooms.get(a.location) ?? [];
      list.push(a.id);
      rooms.set(a.location, list);
    }
    for (const ids of rooms.values()) {
      if (ids.length > 1) recordCoLocation(ids);
    }
  }, [filteredAgents, addToast]);

  const dismissResponse = useCallback((agentId: string) => {
    openBubbleIds.current.delete(agentId);
    setAgentResponses((prev) => {
      const next = new Map(prev);
      next.delete(agentId);
      return next;
    });
  }, []);

  const saveHandoffToVault = useCallback((agentId: string, messages: ConversationMessage[]) => {
    if (messages.length < 2) return;

    const recent = messages.slice(-6);
    const summary = recent
      .map((m) => `[${m.role === "user" ? "User" : "Agent"}]: ${m.text.slice(0, 200)}`)
      .join("\n");
    const handoffContent = `Session closed with ${messages.length} messages.\n\n${summary}`;

    const headers = { "Content-Type": "application/json" };
    const vaultPost = (category: string, content: string, tags: string[]) =>
      fetch("/api/memory/vault", {
        method: "POST", headers,
        body: JSON.stringify({ agentId, category, content, tags }),
      }).catch(() => {});

    // Save handoff summary
    vaultPost("handoffs", handoffContent, ["auto-handoff", "session-close"]);

    // Extract decisions and lessons from agent messages
    const agentTexts = messages.filter((m) => m.role === "agent").map((m) => m.text);
    const decisionRx = /\b(decidimos|decidi|decisão\s+(foi|tomada|de)|chose\s+to|will\s+use|going\s+with|optamos\s+por|adotamos|vamos\s+usar|went\s+with|settled\s+on|we\s+decided|we\s+chose|conclus[aã]o:|recomenda[çc]|recommend|sugest[aã]o|suggest|propon|propose|abordagem|approach:)\b/i;
    const lessonRx = /\b(we\s+learned|lesson:|note:|aprendemos|li[çc][aã]o|insight:|descoberta:|observa[çc][aã]o:|importante:|important:|takeaway|risco|risk:|gap|melhoria|improvement|ponto\s+(forte|fraco)|stack\s+principal|arquitetura|architecture:)\b/i;

    const decisions: string[] = [];
    const lessons: string[] = [];
    for (const text of agentTexts) {
      for (const line of text.split("\n")) {
        const t = line.trim();
        if (t.length < 15) continue;
        if (decisionRx.test(t) && decisions.length < 10) decisions.push(t.slice(0, 300));
        else if (lessonRx.test(t) && lessons.length < 10) lessons.push(t.slice(0, 300));
      }
    }

    if (decisions.length > 0) {
      vaultPost("decisions", decisions.map((d) => `- ${d}`).join("\n"), ["auto-extract", "session-close"]);
    }
    if (lessons.length > 0) {
      vaultPost("lessons", lessons.map((l) => `- ${l}`).join("\n"), ["auto-extract", "session-close"]);
    }
  }, []);

  const handleCloseWithHandoff = useCallback((agentId: string) => {
    const messages = conversationsRef.current.get(agentId) ?? [];
    const nonInternal = messages.filter((m) => !m.internal);
    if (nonInternal.length > 0) {
      fetch("/api/memory/checkpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId, messages: nonInternal, modelId: modelIdRef.current || undefined }),
      }).catch(() => {});
      saveHandoffToVault(agentId, nonInternal);
    }
    dismissResponse(agentId);
  }, [dismissResponse, saveHandoffToVault]);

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
    openBubbleIds.current.add(agent.id);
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

  const openEmptyBubble = useCallback(async (agent: Agent) => {
    openBubbleIds.current.add(agent.id);
    setAgentResponses((prev) =>
      new Map(prev).set(agent.id, {
        text: "",
        agentName: agent.displayName,
        timestamp: new Date().toISOString(),
        order: ++responseCounter,
      })
    );
    try {
      const recoverRes = await fetch(`/api/memory/checkpoint?agentId=${agent.id}`);
      if (recoverRes.ok) {
        const { checkpoint } = await recoverRes.json();
        if (checkpoint) {
          pendingRecoverRef.current = {
            agentId: agent.id,
            messages: checkpoint.messages,
            chatId: checkpoint.chatId,
          };
        }
      }
    } catch { /* ignore recovery errors */ }
  }, []);

  const handleAgentClick = useCallback(
    (agent: Agent, element: HTMLElement, e: React.MouseEvent) => {
      playSound("click");
      const rect = element.getBoundingClientRect();

      const openPopup = (r: DOMRect) => {
        setPopupAnchor(r);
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
        // Single-agent click → open ChatDrawer
        setSelectedIds(new Set());
        setPopupAnchor(null);
        setDrawerAgentId(agent.id);
      }
    },
    []
  );

  const handleAgentClick3D = useCallback(
    (agent: Agent, clientX: number, clientY: number, ctrlKey: boolean) => {
      const rect = new DOMRect(clientX - 50, clientY - 20, 100, 40);
      const syntheticEvent = { ctrlKey, metaKey: false } as React.MouseEvent;
      handleAgentClick(agent, { getBoundingClientRect: () => rect } as unknown as HTMLElement, syntheticEvent);
    },
    [handleAgentClick]
  );

  const handleClosePopup = useCallback(() => {
    setSelectedIds(new Set());
    setPopupAnchor(null);
  }, []);

  const syncConversations = useCallback((agentId: string, msgs: ConversationMessage[]) => {
    conversationsRef.current.set(agentId, msgs);
    dirtyAgentsRef.current.add(agentId);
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
      openBubbleIds.current.add(agentId);
      playSound("send");

      const order = ++responseCounter;
      let streamedText = "";

      const pendingRecover = pendingRecoverRef.current?.agentId === agentId ? pendingRecoverRef.current : null;
      if (pendingRecover) pendingRecoverRef.current = null;

      let thinkingBuf = "";
      let thinkingFlushed = false;

      streamCommandToAgent(agentId, command, {
        onThinking(text) {
          thinkingBuf += text;
          setThinkingTexts((prev) => new Map(prev).set(agentId, thinkingBuf));
        },
        onStatus(text) {
          setThinkingTexts((prev) => new Map(prev).set(agentId, text));
        },
        onChunk(text) {
          // First chunk: flush accumulated thinking as a collapsible block
          if (!thinkingFlushed && thinkingBuf.trim()) {
            streamedText += `\n\`\`\`thinking\n${thinkingBuf.trim()}\n\`\`\`\n`;
            thinkingFlushed = true;
          }
          if (!thinkingFlushed) thinkingFlushed = true;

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
          playSound("receive");
          addToast(`${data.agentName || agentId} respondeu`, "success", agentId);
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

          const displayNameToId = new Map(agents.map((a) => [a.displayName.toLowerCase(), a.id]));
          const segments = parseMultiAgentResponse(finalText, displayNameToId, agentId);
          if (segments.length > 0) {
            setAgentResponses((prev) => {
              const next = new Map(prev);
              for (const seg of segments) {
                next.set(seg.agentId, {
                  text: seg.message,
                  agentName: seg.displayName,
                  timestamp: new Date().toISOString(),
                  order: ++responseCounter,
                });
              }
              return next;
            });
            for (const seg of segments) {
              const existing = conversationsRef.current.get(seg.agentId) ?? [];
              syncConversations(seg.agentId, [...existing, { role: "agent" as const, text: seg.message }]);
            }
          }
        },
        onToolCall(data) {
          if (!thinkingFlushed && thinkingBuf.trim()) {
            streamedText += `\n\`\`\`thinking\n${thinkingBuf.trim()}\n\`\`\`\n`;
            thinkingFlushed = true;
          }
          if (!thinkingFlushed) thinkingFlushed = true;

          const tag = data.subtype === "completed" ? "tool-end" : "tool-start";
          let line = data.tool ?? "tool";
          if (data.summary) line += ` | ${data.summary}`;
          if (data.subtype === "completed" && data.exitCode !== undefined) {
            line += ` | exit ${data.exitCode}`;
          }
          const marker = `\n\`\`\`${tag}\n${line}\n\`\`\`\n`;
          streamedText += marker;

          setThinkingIds((prev) => {
            const next = new Set(prev);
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
            syncConversations(agentId, [...latest.slice(0, -1), { role: "agent" as const, text: streamedText }]);
          } else {
            syncConversations(agentId, [...latest, { role: "agent" as const, text: streamedText }]);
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
          playSound("error");
          addToast(`Erro com ${agentId}`, "error", agentId);
          setAgentResponses((prev) => new Map(prev).set(agentId, {
            text: `Erro: ${text}`,
            agentName: agentId,
            timestamp: new Date().toISOString(),
            order,
          }));
        },
      }, controller.signal, modelId, !!pendingRecover, pendingRecover?.messages).catch((err) => {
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
    [syncConversations, setStats, agents, modelId]
  );

  const handleSendCommand = useCallback(
    (command: string, targetAgents: Agent[]) => {
      handleClosePopup();
      if (targetAgents.length > 1) {
        recordInteraction(targetAgents.map((a) => a.id), 2);
      }
      for (const agent of targetAgents) {
        sendToAgent(agent.id, command);
      }
    },
    [handleClosePopup, sendToAgent]
  );

  const handleCtxMenuCommand = useCallback(
    (agentId: string, command: string) => {
      setCtxMenu(null);
      setDrawerAgentId(agentId);
      setTimeout(() => sendToAgent(agentId, command), 100);
    },
    [sendToAgent]
  );

  const handleReply = useCallback(
    (agentId: string, message: string) => {
      sendToAgent(agentId, message);
    },
    [sendToAgent]
  );

  const selectedAgents = filteredAgents.filter((a) => selectedIds.has(a.id));
  const containerRect = containerRef.current?.getBoundingClientRect();

  // Exclude the drawer agent from SpeechBubbleOverlay to avoid duplication
  const bubbleResponses = drawerAgentId
    ? new Map([...agentResponses].filter(([id]) => id !== drawerAgentId))
    : agentResponses;

  const drawerAgent = drawerAgentId ? agents.find((a) => a.id === drawerAgentId) ?? null : null;

  if (loading && agents.length === 0) {
    return (
      <div className="main-content">
        <div className="loading-indicator">LOADING BMAD DATA...</div>
      </div>
    );
  }

  return (
    <div className="main-content" ref={containerRef}>
      <Sidebar
        agents={agents}
        selectedAgentId={drawerAgentId}
        onSelectAgent={(agent) => setDrawerAgentId(agent.id)}
        onAgentContextMenu={handleAgentContextMenu}
      />
      <div className={`main-content__view${viewFading ? " main-content__view--fading" : ""}`}>
      <div className="main-content__view-header">
        <ViewToggle viewMode={viewMode} onToggle={handleViewToggle} />
      </div>
      {viewMode === "2d" ? (
        <>
          <ConferenceRoom
            agents={filteredAgents}
            selectedIds={selectedIds}
            thinkingIds={thinkingIds}
            arrivingIds={arrivingIds}
            agentStats={agentStats}
            onAgentClick={handleAgentClick}
            onAgentContextMenu={handleAgentContextMenu}
          />
          <div className="rooms-row">
            <JarvisOffice
              agents={filteredAgents}
              selectedIds={selectedIds}
              thinkingIds={thinkingIds}
              arrivingIds={arrivingIds}
              agentStats={agentStats}
              onAgentClick={handleAgentClick}
              onAgentContextMenu={handleAgentContextMenu}
              onEgg={triggerEgg}
            />
            <Kitchen
              agents={filteredAgents}
              selectedIds={selectedIds}
              thinkingIds={thinkingIds}
              arrivingIds={arrivingIds}
              agentStats={agentStats}
              onAgentClick={handleAgentClick}
              onAgentContextMenu={handleAgentContextMenu}
              onEgg={triggerEgg}
            />
          </div>
        </>
      ) : (
        <Scene3D
          agents={filteredAgents}
          selectedIds={selectedIds}
          thinkingIds={thinkingIds}
          onAgentClick3D={handleAgentClick3D}
          onEgg={triggerEgg}
          session={session}
          clearWorkflow={clearWorkflow}
        />
      )}
      <WorkspaceGrid
        agents={workspaceAgents}
        selectedIds={selectedIds}
        thinkingIds={thinkingIds}
        arrivingIds={arrivingIds}
        agentStats={agentStats}
        onAgentClick={handleAgentClick}
        onAgentContextMenu={handleAgentContextMenu}
      />
      </div>{/* end main-content__view */}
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
        responses={bubbleResponses}
        conversations={conversations}
        thinkingIds={thinkingIds}
        streamingIds={streamingIds}
        thinkingTexts={thinkingTexts}
        onDismiss={dismissResponse}
        onReply={handleReply}
        onFocus={bringToFront}
        onStop={stopAgent}
        onCloseWithHandoff={handleCloseWithHandoff}
      />
      {drawerAgent && (
        <ChatDrawer
          agent={drawerAgent}
          conversation={conversations.get(drawerAgent.id) ?? []}
          activeResponse={agentResponses.get(drawerAgent.id) ?? null}
          isThinking={thinkingIds.has(drawerAgent.id)}
          isStreaming={streamingIds.has(drawerAgent.id)}
          thinkingText={thinkingTexts.get(drawerAgent.id) ?? ""}
          onSend={handleReply}
          onClose={() => {
            const id = drawerAgent.id;
            const msgs = conversationsRef.current.get(id) ?? [];
            const nonInternal = msgs.filter((m) => !m.internal);
            if (nonInternal.length > 0) {
              fetch("/api/memory/checkpoint", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ agentId: id, messages: nonInternal, modelId: modelIdRef.current || undefined }),
              }).catch(() => {});
              saveHandoffToVault(id, nonInternal);
            }
            setDrawerAgentId(null);
          }}
          onStop={stopAgent}
        />
      )}
      {ctxMenu && agentMenus[ctxMenu.agent.id] && (
        <AgentContextMenu
          agent={ctxMenu.agent}
          items={agentMenus[ctxMenu.agent.id]}
          x={ctxMenu.x}
          y={ctxMenu.y}
          onCommand={handleCtxMenuCommand}
          onClose={() => setCtxMenu(null)}
        />
      )}
      <EventToast toasts={toasts} onDismiss={dismissToast} />
      <RoomTransition transitions={transitions} onDone={dismissTransition} />
      <button
        className={`quest-log-toggle ${questLogOpen ? "quest-log-toggle--active" : ""}`}
        onClick={() => { setQuestLogOpen((v) => !v); playSound("click"); }}
        title="Quest Log"
      >
        📜 QUESTS
      </button>
      {questLogOpen && (
        <QuestLog
          agents={filteredAgents}
          conversations={conversations}
          thinkingIds={thinkingIds}
          streamingIds={streamingIds}
          agentStats={agentStats}
          onClose={() => setQuestLogOpen(false)}
        />
      )}
    </div>
  );
}
