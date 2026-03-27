"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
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
import { MessageRenderer } from "./MessageRenderer";
import { Sidebar } from "./Sidebar";
import { SpeechBubbleOverlay } from "./SpeechBubbleOverlay";
import { AgentContextMenu, type StructuredMenuItem } from "./AgentContextMenu";
import { EventToast, type ToastEvent } from "./EventToast";
import { RoomTransition, type TransitionEvent } from "./RoomTransition";
import { QuestLog } from "./QuestLog";
import { useEggTrigger } from "./Layout";
import { useModelSelection } from "./ModelBar";
import { useTheme } from "./ThemeProvider";
import { useDashboardContext } from "./AgentsProvider";
import { useFilterContext } from "./FilterContext";
import { playSound } from "@/lib/sound";
import { recordInteraction, recordCoLocation } from "@/lib/synergy";
import { parseMultiAgentResponse } from "@/lib/parseMultiAgentResponse";
import type { Location, ChatRoom } from "@/lib/types";
import type { ConversationMessage, RoomMessage, FileDiffData } from "@/lib/memory/types";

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

interface FileDiffEvent {
  filePath: string;
  diff: string;
  originalContent: string;
}

interface StreamCallbacks {
  onChunk: (text: string) => void;
  onThinking: (text: string) => void;
  onStatus: (text: string) => void;
  onDone: (data: { agentName: string; fullText: string; sideEffect?: string; tokensIn?: number; tokensOut?: number; stopReason?: string }) => void;
  onError: (text: string) => void;
  onToolCall?: (data: ToolCallEvent) => void;
  onFileDiff?: (data: FileDiffEvent) => void;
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
    let receivedDone = false;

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
            else if (event.type === "done") { receivedDone = true; callbacks.onDone(event); }
            else if (event.type === "error") { receivedDone = true; callbacks.onError(event.text); }
            else if (event.type === "tool_call") callbacks.onToolCall?.(event as ToolCallEvent);
            else if (event.type === "file_diff") callbacks.onFileDiff?.(event as FileDiffEvent);
          } catch { /* skip malformed events */ }
        }
      }
    } catch (err) {
      if (signal?.aborted) return;
      throw err;
    }

    if (!receivedDone) {
      callbacks.onDone({
        agentName: agentId,
        fullText: "",
        sideEffect: "Stream encerrado sem resposta final — possível timeout ou esgotamento de contexto.",
      });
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
  const { theme } = useTheme();
  const isTeamsLayout = theme === "teams";

  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomConversations, setRoomConversations] = useState<Map<string, RoomMessage[]>>(new Map());
  const roomConversationsRef = useRef<Map<string, RoomMessage[]>>(new Map());
  const dirtyRoomsRef = useRef<Set<string>>(new Set());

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
  const roomChatBodyRef = useRef<HTMLDivElement>(null);
  const roomTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const loadedRef = useRef(false);
  const openBubbleIds = useRef<Set<string>>(new Set());
  const pendingRecoverRef = useRef<RecoverData | null>(null);
  const [toasts, setToasts] = useState<ToastEvent[]>([]);
  const toastIdRef = useRef(0);

  const [transitions, setTransitions] = useState<TransitionEvent[]>([]);
  const [arrivingIds, setArrivingIds] = useState<Set<string>>(new Set());
  const [questLogOpen, setQuestLogOpen] = useState(false);
  const [activityPortal, setActivityPortal] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.getElementById("activity-portal-target");
    if (el) setActivityPortal(el);
  }, []);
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

  const updateConversationDiff = useCallback((agentId: string, filePath: string, newStatus: "approved" | "denied") => {
    setConversations((prev) => {
      const msgs = prev.get(agentId);
      if (!msgs) return prev;
      const next = new Map(prev);
      const updated = msgs.map((m) => {
        if (m.role !== "agent" || !m.diffs) return m;
        const hasDiff = m.diffs.some((d) => d.filePath === filePath && d.status === "pending");
        if (!hasDiff) return m;
        return {
          ...m,
          diffs: m.diffs.map((d) => d.filePath === filePath ? { ...d, status: newStatus } : d),
        };
      });
      next.set(agentId, updated);
      conversationsRef.current = next;
      return next;
    });
  }, []);

  const handleApproveDiff = useCallback((agentId: string, filePath: string) => {
    updateConversationDiff(agentId, filePath, "approved");
    addToast(`Aprovado: ${filePath}`, "success", agentId);
  }, [updateConversationDiff, addToast]);

  const handleDenyDiff = useCallback(async (agentId: string, filePath: string) => {
    const msgs = conversationsRef.current.get(agentId) ?? [];
    let diffData: FileDiffData | undefined;
    for (const m of msgs) {
      if (m.diffs) {
        const found = m.diffs.find((d) => d.filePath === filePath && d.status === "pending");
        if (found) { diffData = found; break; }
      }
    }
    if (!diffData) return;

    try {
      const res = await fetch("/api/files/revert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath: diffData.filePath, originalContent: diffData.originalContent }),
      });
      if (!res.ok) {
        addToast(`Erro ao reverter ${filePath}`, "error", agentId);
        return;
      }
    } catch {
      addToast(`Erro ao reverter ${filePath}`, "error", agentId);
      return;
    }

    updateConversationDiff(agentId, filePath, "denied");
    addToast(`Revertido: ${filePath}`, "info", agentId);
  }, [updateConversationDiff, addToast]);

  const handleApproveAll = useCallback((agentId: string) => {
    setConversations((prev) => {
      const msgs = prev.get(agentId);
      if (!msgs) return prev;
      const next = new Map(prev);
      const updated = msgs.map((m) => {
        if (m.role !== "agent" || !m.diffs) return m;
        const hasPending = m.diffs.some((d) => d.status === "pending");
        if (!hasPending) return m;
        return { ...m, diffs: m.diffs.map((d) => d.status === "pending" ? { ...d, status: "approved" as const } : d) };
      });
      next.set(agentId, updated);
      conversationsRef.current = next;
      return next;
    });
    addToast("Todas as alterações aprovadas", "success", agentId);
  }, [addToast]);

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

    fetch("/api/rooms")
      .then((r) => r.json())
      .then((data) => { if (data.rooms) setRooms(data.rooms); })
      .catch(() => {});

    fetch("/api/memory?action=room-conversations")
      .then((r) => r.json())
      .then((data) => {
        if (!data.roomConversations) return;
        const entries = Object.entries(data.roomConversations) as [string, RoomMessage[]][];
        for (const [roomId, msgs] of entries) {
          if (msgs.length > 0) {
            roomConversationsRef.current.set(roomId, msgs);
          }
        }
        if (entries.length > 0) {
          setRoomConversations(new Map(roomConversationsRef.current));
        }
      })
      .catch(() => {});
  }, []);

  const handleCreateRoom = useCallback((room: ChatRoom) => {
    setRooms((prev) => [...prev, room]);
  }, []);

  const handleDeleteRoom = useCallback((roomId: string) => {
    fetch("/api/rooms", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: roomId }),
    }).catch(() => {});
    setRooms((prev) => prev.filter((r) => r.id !== roomId));
    if (activeRoomId === roomId) setActiveRoomId(null);
  }, [activeRoomId]);

  const handleSelectRoom = useCallback((room: ChatRoom) => {
    setActiveRoomId(room.id);
    setDrawerAgentId(null);
  }, []);

  const activeRoom = activeRoomId ? rooms.find((r) => r.id === activeRoomId) ?? null : null;
  const activeRoomAgents = activeRoom ? agents.filter((a) => activeRoom.agentIds.includes(a.id)) : [];

  // Auto-scroll room chat to bottom on new messages / streaming / room change
  useEffect(() => {
    const el = roomChatBodyRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [activeRoomId, roomConversations, thinkingIds, streamingIds]);

  useEffect(() => {
    const interval = setInterval(() => {
      const dirty = dirtyAgentsRef.current;
      const dirtyRooms = dirtyRoomsRef.current;
      if (dirty.size === 0 && dirtyRooms.size === 0) return;

      const convs = conversationsRef.current;
      const payload: Record<string, ConversationMessage[]> = {};
      for (const id of dirty) {
        const msgs = convs.get(id);
        if (msgs && msgs.length > 0) payload[id] = msgs;
      }
      dirty.clear();

      let roomPayload: Record<string, RoomMessage[]> | undefined;
      if (dirtyRooms.size > 0) {
        roomPayload = {};
        for (const roomId of dirtyRooms) {
          const msgs = roomConversationsRef.current.get(roomId);
          if (msgs && msgs.length > 0) roomPayload[roomId] = msgs;
        }
        dirtyRooms.clear();
      }

      if (Object.keys(payload).length === 0 && !roomPayload) return;
      fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save-conversations", conversations: payload, roomConversations: roomPayload, modelId: modelId || undefined }),
      }).catch(() => {});
    }, 30_000);
    return () => clearInterval(interval);
  }, [modelId]);

  const modelIdRef = useRef(modelId);
  useEffect(() => { modelIdRef.current = modelId; }, [modelId]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      const dirty = dirtyAgentsRef.current;
      const dirtyRooms = dirtyRoomsRef.current;
      if (dirty.size === 0 && dirtyRooms.size === 0) return;
      const convs = conversationsRef.current;
      const payload: Record<string, ConversationMessage[]> = {};
      for (const id of dirty) {
        const msgs = convs.get(id);
        if (msgs && msgs.length > 0) payload[id] = msgs;
      }
      let roomPayload: Record<string, RoomMessage[]> | undefined;
      if (dirtyRooms.size > 0) {
        roomPayload = {};
        for (const roomId of dirtyRooms) {
          const msgs = roomConversationsRef.current.get(roomId);
          if (msgs && msgs.length > 0) roomPayload[roomId] = msgs;
        }
      }
      if (Object.keys(payload).length === 0 && !roomPayload) return;
      navigator.sendBeacon(
        "/api/memory",
        new Blob(
          [JSON.stringify({ action: "save-conversations", conversations: payload, roomConversations: roomPayload, modelId: modelIdRef.current || undefined })],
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

  const syncRoomConversation = useCallback((roomId: string, msgs: RoomMessage[]) => {
    roomConversationsRef.current.set(roomId, msgs);
    dirtyRoomsRef.current.add(roomId);
    setRoomConversations((prev) => new Map(prev).set(roomId, msgs));
  }, []);

  const addRoomUserMsg = useCallback((roomId: string, text: string, targetAgentIds?: string[]) => {
    const current = [...(roomConversationsRef.current.get(roomId) ?? [])];
    const msg: RoomMessage = { role: "user", text };
    if (targetAgentIds && targetAgentIds.length > 0) msg.targetAgentIds = targetAgentIds;
    current.push(msg);
    syncRoomConversation(roomId, current);
  }, [syncRoomConversation]);

  const addOrUpdateRoomAgentMsg = useCallback((roomId: string, agentId: string, text: string) => {
    const current = [...(roomConversationsRef.current.get(roomId) ?? [])];
    let idx = -1;
    for (let i = current.length - 1; i >= 0; i--) {
      if (current[i].role === "user") break;
      if (current[i].role === "agent" && current[i].agentId === agentId) {
        idx = i;
        break;
      }
    }
    if (idx >= 0) {
      current[idx] = { ...current[idx], text };
    } else {
      current.push({ role: "agent", text, agentId });
    }
    syncRoomConversation(roomId, current);
  }, [syncRoomConversation]);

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
    (agentId: string, command: string, msgMeta?: { targetAgentIds?: string[] }, roomId?: string) => {
      const prevController = abortControllers.current.get(agentId);
      if (prevController) prevController.abort();

      const controller = new AbortController();
      abortControllers.current.set(agentId, controller);

      const current = conversationsRef.current.get(agentId) ?? [];
      const userMsg: ConversationMessage = { role: "user", text: command };
      if (msgMeta?.targetAgentIds) userMsg.targetAgentIds = msgMeta.targetAgentIds;
      const withUser = [...current, userMsg];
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
      const collectedDiffs: FileDiffData[] = [];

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
          if (roomId) addOrUpdateRoomAgentMsg(roomId, agentId, streamedText);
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
          let finalText = streamedText || data.fullText || "";
          const wasTruncated = finalText.includes("⧉") || data.stopReason === "max_tokens" || data.stopReason === "error";
          if (wasTruncated && !finalText.includes("\n\n---\n")) {
            finalText += "\n\n---\n⚠️ **Resposta interrompida** — o agente esgotou o contexto disponível. Os comandos executados acima foram realizados, mas a resposta final não foi concluída.";
          }
          const finalTokensOut = (data.tokensOut && data.tokensOut > 0) ? data.tokensOut : estimateTokens(finalText);
          const finalTokensIn = (data.tokensIn && data.tokensIn > 0) ? data.tokensIn : baseTokensIn;
          setStats(agentId, { messages: baseMessages + 1, tokensIn: finalTokensIn, tokensOut: baseTokensOut + finalTokensOut });
          playSound("receive");
          addToast(
            wasTruncated
              ? `${data.agentName || agentId}: resposta truncada (contexto esgotado)`
              : `${data.agentName || agentId} respondeu`,
            wasTruncated ? "warning" : "success",
            agentId,
          );
          setAgentResponses((prev) => new Map(prev).set(agentId, {
            text: finalText,
            agentName: data.agentName || agentId,
            timestamp: new Date().toISOString(),
            order,
            sideEffect: data.sideEffect,
          }));
          const agentMsg: ConversationMessage = { role: "agent" as const, text: finalText };
          if (collectedDiffs.length > 0) agentMsg.diffs = collectedDiffs;

          const latest = conversationsRef.current.get(agentId) ?? [];
          const hasAgentMsg = latest.length > 0 && latest[latest.length - 1].role === "agent";
          if (hasAgentMsg) {
            syncConversations(agentId, [...latest.slice(0, -1), agentMsg]);
          } else {
            syncConversations(agentId, [...latest, agentMsg]);
          }
          if (roomId) addOrUpdateRoomAgentMsg(roomId, agentId, finalText);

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
        onFileDiff(data) {
          collectedDiffs.push({
            filePath: data.filePath,
            diff: data.diff,
            originalContent: data.originalContent,
            status: "pending",
          });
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
    [syncConversations, setStats, agents, modelId, addOrUpdateRoomAgentMsg, addToast]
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

  const handleRoomMessage = useCallback(
    (message: string, targetAgentIds?: string[]) => {
      if (!activeRoom) return;
      const targets = targetAgentIds && targetAgentIds.length > 0
        ? targetAgentIds.filter((id) => activeRoom.agentIds.includes(id))
        : activeRoom.agentIds;
      const meta = targetAgentIds && targetAgentIds.length > 0
        ? { targetAgentIds }
        : undefined;
      addRoomUserMsg(activeRoom.id, message, targetAgentIds);
      for (const agentId of targets) {
        sendToAgent(agentId, message, meta, activeRoom.id);
      }
    },
    [activeRoom, sendToAgent, addRoomUserMsg]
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
        onSelectAgent={(agent) => { setDrawerAgentId(agent.id); setActiveRoomId(null); }}
        onAgentContextMenu={handleAgentContextMenu}
        rooms={rooms}
        selectedRoomId={activeRoomId}
        onSelectRoom={handleSelectRoom}
        onCreateRoom={handleCreateRoom}
        onDeleteRoom={handleDeleteRoom}
      />
      <div className={`main-content__view${viewFading ? " main-content__view--fading" : ""}${isTeamsLayout ? " main-content__view--teams" : ""}`}>
      {isTeamsLayout ? (
        /* Teams layout: chat fills the entire center area */
        activeRoom ? (
          <div className="teams-room-chat">
            <div className="teams-room-chat__header">
              <span className="teams-room-chat__name">{activeRoom.name}</span>
              <span className="teams-room-chat__meta">{activeRoomAgents.length} agentes</span>
            </div>
            <div className="teams-room-chat__body" ref={roomChatBodyRef}>
              {(() => {
                const roomMsgs = roomConversations.get(activeRoom.id) ?? [];
                const lastUserIdx = roomMsgs.findLastIndex((m) => m.role === "user");
                const timeline: React.ReactNode[] = [];

                for (let i = 0; i < roomMsgs.length; i++) {
                  const msg = roomMsgs[i];
                  if (msg.role === "user") {
                    const targetNames = msg.targetAgentIds
                      ? msg.targetAgentIds.map((tid) => activeRoomAgents.find((a) => a.id === tid)?.displayName ?? tid).join(", ")
                      : null;
                    timeline.push(
                      <div key={`user-${i}`} className={`chat-drawer__msg chat-drawer__msg--user${targetNames ? " chat-drawer__msg--targeted" : ""}`}>
                        <span className="chat-drawer__msg-label">
                          {targetNames ? `YOU → ${targetNames}` : "YOU"}
                        </span>
                        <div className="chat-drawer__user-text">{msg.text}</div>
                      </div>
                    );
                  } else if (msg.role === "agent" && msg.text) {
                    const agentInfo = activeRoomAgents.find((a) => a.id === msg.agentId);
                    const isInCurrentRound = i > lastUserIdx;
                    const isAgentStreaming = isInCurrentRound && streamingIds.has(msg.agentId ?? "");
                    timeline.push(
                      <div key={`agent-${msg.agentId}-${i}`} className="chat-drawer__msg chat-drawer__msg--agent">
                        <span className="chat-drawer__msg-label">{agentInfo?.displayName ?? msg.agentId}</span>
                        <div className="chat-drawer__agent-text">
                          <MessageRenderer text={msg.text} />
                          {isAgentStreaming && <span className="chat-drawer__cursor">▋</span>}
                        </div>
                      </div>
                    );
                  }
                }

                for (const agent of activeRoomAgents) {
                  if (thinkingIds.has(agent.id)) {
                    timeline.push(
                      <div key={`thinking-${agent.id}`} className="chat-drawer__msg chat-drawer__msg--thinking">
                        <span className="chat-drawer__msg-label">{agent.displayName}</span>
                        <div className="chat-drawer__thinking">Pensando...</div>
                      </div>
                    );
                  }
                }

                return timeline;
              })()}
            </div>
            <div className="teams-room-chat__footer">
              {mentionQuery !== null && (() => {
                const q = mentionQuery.toLowerCase();
                const matches = activeRoomAgents.filter((a) =>
                  a.displayName.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)
                );
                if (matches.length === 0) return null;
                return (
                  <div className="mention-autocomplete">
                    {matches.map((a, i) => (
                      <button
                        key={a.id}
                        className={`mention-autocomplete__item${i === mentionIdx ? " mention-autocomplete__item--active" : ""}`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const ta = roomTextareaRef.current;
                          if (!ta) return;
                          const val = ta.value;
                          const atPos = val.lastIndexOf("@");
                          if (atPos === -1) return;
                          ta.value = val.slice(0, atPos) + `@${a.displayName} `;
                          ta.focus();
                          setMentionQuery(null);
                          setMentionIdx(0);
                        }}
                      >
                        <span className="mention-autocomplete__name">{a.displayName}</span>
                        <span className="mention-autocomplete__role">{a.id}</span>
                      </button>
                    ))}
                  </div>
                );
              })()}
              <textarea
                ref={roomTextareaRef}
                className="chat-drawer__input"
                placeholder="Mensagem para a sala... (use @agente para mensagem individual)"
                onKeyDown={(e) => {
                  if (mentionQuery !== null) {
                    const q = mentionQuery.toLowerCase();
                    const matches = activeRoomAgents.filter((a) =>
                      a.displayName.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)
                    );
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setMentionIdx((prev) => (prev + 1) % Math.max(matches.length, 1));
                      return;
                    }
                    if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setMentionIdx((prev) => (prev - 1 + Math.max(matches.length, 1)) % Math.max(matches.length, 1));
                      return;
                    }
                    if ((e.key === "Tab" || e.key === "Enter") && matches.length > 0) {
                      e.preventDefault();
                      const selected = matches[mentionIdx % matches.length];
                      const ta = e.target as HTMLTextAreaElement;
                      const val = ta.value;
                      const atPos = val.lastIndexOf("@");
                      if (atPos !== -1) {
                        ta.value = val.slice(0, atPos) + `@${selected.displayName} `;
                      }
                      setMentionQuery(null);
                      setMentionIdx(0);
                      return;
                    }
                    if (e.key === "Escape") {
                      setMentionQuery(null);
                      setMentionIdx(0);
                      return;
                    }
                  }
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    const val = (e.target as HTMLTextAreaElement).value.trim();
                    if (val) {
                      const mentionPattern = /@([\w\s]+?)(?=\s|$)/g;
                      const mentioned: string[] = [];
                      let match;
                      while ((match = mentionPattern.exec(val)) !== null) {
                        const name = match[1].trim().toLowerCase();
                        const agent = activeRoomAgents.find(
                          (a) => a.displayName.toLowerCase() === name || a.id.toLowerCase() === name
                        );
                        if (agent) mentioned.push(agent.id);
                      }
                      const cleanMsg = val.replace(/@[\w\s]+?(?=\s@|\s*$)/g, "").replace(/\s{2,}/g, " ").trim() || val;
                      handleRoomMessage(cleanMsg, mentioned.length > 0 ? mentioned : undefined);
                      (e.target as HTMLTextAreaElement).value = "";
                      setMentionQuery(null);
                    }
                  }
                }}
                onInput={(e) => {
                  const ta = e.target as HTMLTextAreaElement;
                  const val = ta.value;
                  const cursor = ta.selectionStart;
                  const textBefore = val.slice(0, cursor);
                  const atMatch = textBefore.match(/@(\w*)$/);
                  if (atMatch) {
                    setMentionQuery(atMatch[1]);
                    setMentionIdx(0);
                  } else {
                    setMentionQuery(null);
                  }
                }}
                onBlur={() => {
                  setTimeout(() => setMentionQuery(null), 200);
                }}
                rows={2}
              />
            </div>
          </div>
        ) : drawerAgent ? (
          <ChatDrawer
            agent={drawerAgent}
            conversation={conversations.get(drawerAgent.id) ?? []}
            activeResponse={agentResponses.get(drawerAgent.id) ?? null}
            isThinking={thinkingIds.has(drawerAgent.id)}
            isStreaming={streamingIds.has(drawerAgent.id)}
            thinkingText={thinkingTexts.get(drawerAgent.id) ?? ""}
            onSend={handleReply}
            onApproveDiff={(fp) => handleApproveDiff(drawerAgent.id, fp)}
            onDenyDiff={(fp) => handleDenyDiff(drawerAgent.id, fp)}
            onApproveAll={() => handleApproveAll(drawerAgent.id)}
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
        ) : (
          <div className="teams-empty-state">
            <div className="teams-empty-state__icon">💬</div>
            <div className="teams-empty-state__title">Selecione um agente</div>
            <div className="teams-empty-state__subtitle">Escolha um agente na barra lateral para iniciar uma conversa</div>
          </div>
        )
      ) : (
        <>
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
        </>
      )}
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
      {!isTeamsLayout && drawerAgent && (
        <ChatDrawer
          agent={drawerAgent}
          conversation={conversations.get(drawerAgent.id) ?? []}
          activeResponse={agentResponses.get(drawerAgent.id) ?? null}
          isThinking={thinkingIds.has(drawerAgent.id)}
          isStreaming={streamingIds.has(drawerAgent.id)}
          thinkingText={thinkingTexts.get(drawerAgent.id) ?? ""}
          onSend={handleReply}
          onApproveDiff={(fp) => handleApproveDiff(drawerAgent.id, fp)}
          onDenyDiff={(fp) => handleDenyDiff(drawerAgent.id, fp)}
          onApproveAll={() => handleApproveAll(drawerAgent.id)}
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
      {!isTeamsLayout && (
        <button
          className={`quest-log-toggle ${questLogOpen ? "quest-log-toggle--active" : ""}`}
          onClick={() => { setQuestLogOpen((v) => !v); playSound("click"); }}
          title="Quest Log"
        >
          📜 QUESTS
        </button>
      )}
      {!isTeamsLayout && questLogOpen && (
        <QuestLog
          agents={filteredAgents}
          conversations={conversations}
          thinkingIds={thinkingIds}
          streamingIds={streamingIds}
          agentStats={agentStats}
          onClose={() => setQuestLogOpen(false)}
        />
      )}
      {isTeamsLayout && activityPortal && createPortal(
        <button
          className={`quest-log-toggle quest-log-toggle--teams ${questLogOpen ? "quest-log-toggle--active" : ""}`}
          onClick={() => { setQuestLogOpen((v) => !v); playSound("click"); }}
          title="Activity Center"
        >
          <span className="quest-fab__icon">⚡</span>
          <span className="quest-fab__label">Activity</span>
          {(thinkingIds.size > 0 || streamingIds.size > 0) && (
            <span className="quest-fab__badge">{thinkingIds.size + streamingIds.size}</span>
          )}
        </button>,
        activityPortal,
      )}
      {isTeamsLayout && questLogOpen && (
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
