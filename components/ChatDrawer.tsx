"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { MessageRenderer } from "./MessageRenderer";
import { CopyButton } from "./CopyButton";
import { ThinkingBlock } from "./ThinkingBlock";
import type { Agent } from "@/lib/types";
import type { AgentResponse } from "./MainContent";
import type { ConversationMessage, FileDiffData } from "@/lib/memory/types";

const MIN_WIDTH = 300;
const MAX_WIDTH_RATIO = 0.85;
const STORAGE_KEY = "aiteam-chat-drawer-width";
const HISTORY_KEY = "aiteam-input-history";

function loadHistory(agentId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(`${HISTORY_KEY}-${agentId}`);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveHistory(agentId: string, history: string[]) {
  try { sessionStorage.setItem(`${HISTORY_KEY}-${agentId}`, JSON.stringify(history.slice(0, 50))); } catch {}
}

interface ChatDrawerProps {
  agent: Agent;
  conversation: ConversationMessage[];
  activeResponse: AgentResponse | null;
  isThinking: boolean;
  isStreaming: boolean;
  thinkingText: string;
  onSend: (agentId: string, message: string) => void;
  onClose: () => void;
  onStop: (agentId: string) => void;
  onApproveDiff?: (filePath: string) => void;
  onDenyDiff?: (filePath: string) => void;
  onApproveAll?: () => void;
}

function getStatusColor(status: string): string {
  switch (status) {
    case "working": return "#f39c12";
    case "idle": return "#00c878";
    case "in-meeting": return "#3498db";
    default: return "#555";
  }
}

function getModuleColor(module: string): string {
  switch (module) {
    case "core": return "#9b59b6";
    case "bmm": return "#3498db";
    case "bmgd": return "#e67e22";
    case "bmb": return "#2ecc71";
    default: return "#555";
  }
}

function parseDiffStats(diff: string): { added: number; removed: number } {
  let added = 0, removed = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+") && !line.startsWith("+++")) added++;
    else if (line.startsWith("-") && !line.startsWith("---")) removed++;
  }
  return { added, removed };
}

function InlineDiffCard({
  diff,
  onApprove,
  onDeny,
}: {
  diff: FileDiffData;
  onApprove: () => void;
  onDeny: () => void;
}) {
  const [expanded, setExpanded] = useState(diff.status === "pending");
  const stats = parseDiffStats(diff.diff);
  const fileName = diff.filePath.split("/").pop() || diff.filePath;
  const dirPath = diff.filePath.includes("/") ? diff.filePath.slice(0, diff.filePath.lastIndexOf("/") + 1) : "";

  const lines = diff.diff.split("\n").filter((l) => {
    if (l.startsWith("===") || l.startsWith("---") || l.startsWith("+++")) return false;
    if (l.startsWith("diff ")) return false;
    return true;
  });

  const statusBadge = diff.status === "approved"
    ? <span className="inline-diff__badge inline-diff__badge--approved">Aprovado</span>
    : diff.status === "denied"
    ? <span className="inline-diff__badge inline-diff__badge--denied">Revertido</span>
    : null;

  return (
    <div className={`inline-diff ${diff.status !== "pending" ? "inline-diff--resolved" : ""}`}>
      <div className="inline-diff__header" onClick={() => setExpanded(!expanded)}>
        <div className="inline-diff__file-info">
          <span className="inline-diff__icon">{expanded ? "▾" : "▸"}</span>
          <span className="inline-diff__dir">{dirPath}</span>
          <span className="inline-diff__name">{fileName}</span>
          <span className="inline-diff__stats">
            {stats.added > 0 && <span className="inline-diff__stat--add">+{stats.added}</span>}
            {stats.removed > 0 && <span className="inline-diff__stat--del">-{stats.removed}</span>}
          </span>
          {statusBadge}
        </div>
        {diff.status === "pending" && (
          <div className="inline-diff__actions" onClick={(e) => e.stopPropagation()}>
            <button className="inline-diff__btn inline-diff__btn--approve" onClick={onApprove}>
              <span className="inline-diff__btn-icon">✓</span>
              <span className="inline-diff__btn-label">Aprovar</span>
            </button>
            <button className="inline-diff__btn inline-diff__btn--deny" onClick={onDeny}>
              <span className="inline-diff__btn-icon">✕</span>
              <span className="inline-diff__btn-label">Negar</span>
            </button>
          </div>
        )}
      </div>
      {expanded && (
        <div className="inline-diff__code">
          {lines.map((line, i) => {
            let cls = "inline-diff__line";
            if (line.startsWith("@@")) cls += " inline-diff__line--hunk";
            else if (line.startsWith("+")) cls += " inline-diff__line--add";
            else if (line.startsWith("-")) cls += " inline-diff__line--del";
            return <div key={i} className={cls}>{line || " "}</div>;
          })}
        </div>
      )}
    </div>
  );
}

export function ChatDrawer({
  agent,
  conversation,
  activeResponse,
  isThinking,
  isStreaming,
  thinkingText,
  onSend,
  onClose,
  onStop,
  onApproveDiff,
  onDenyDiff,
  onApproveAll,
}: ChatDrawerProps) {
  const [input, setValue] = useState("");
  const [inputHistory, setInputHistory] = useState<string[]>(() => loadHistory(agent.id));
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [drawerWidth, setDrawerWidth] = useState(() => {
    if (typeof window === "undefined") return 380;
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? Math.max(MIN_WIDTH, Math.min(Number(saved), window.innerWidth * MAX_WIDTH_RATIO)) : 380;
  });
  const bodyRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragging = useRef(false);

  const busy = isThinking || isStreaming;
  const moduleColor = getModuleColor(agent.module);
  const statusColor = getStatusColor(agent.status);

  const onResizeStart = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    dragging.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (ev: PointerEvent) => {
      if (!dragging.current) return;
      const maxW = window.innerWidth * MAX_WIDTH_RATIO;
      const newWidth = Math.max(MIN_WIDTH, Math.min(window.innerWidth - ev.clientX, maxW));
      setDrawerWidth(newWidth);
    };

    const onUp = () => {
      dragging.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      setDrawerWidth((w) => { localStorage.setItem(STORAGE_KEY, String(w)); return w; });
    };

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  }, []);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [agent.id, conversation, isThinking, activeResponse?.text]);

  useEffect(() => {
    if (!busy) textareaRef.current?.focus();
    setInputHistory(loadHistory(agent.id));
    setHistoryIdx(-1);
  }, [agent.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    const text = input.trim();
    if (!text || busy) return;
    setInputHistory((prev) => {
      const next = [text, ...prev.slice(0, 49)];
      saveHistory(agent.id, next);
      return next;
    });
    setHistoryIdx(-1);
    setValue("");
    onSend(agent.id, text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
    if (e.key === "ArrowUp" && !input) {
      e.preventDefault();
      const idx = Math.min(historyIdx + 1, inputHistory.length - 1);
      if (idx >= 0) {
        setHistoryIdx(idx);
        setValue(inputHistory[idx]);
      }
    }
    if (e.key === "Escape") {
      onClose();
    }
  };

  const visible = conversation.filter((m) => !m.internal);
  const displayMessages = (isStreaming && activeResponse && visible.length > 0 && visible[visible.length - 1].role === "agent")
    ? visible.slice(0, -1)
    : visible;

  return (
    <div className="chat-drawer" style={{ width: drawerWidth }}>
      <div className="chat-drawer__resize-handle" onPointerDown={onResizeStart} />
      <div className="chat-drawer__header" style={{ borderLeftColor: moduleColor }}>
        <div className="chat-drawer__agent-info">
          <span className="chat-drawer__agent-name" style={{ color: moduleColor }}>
            {agent.displayName}
          </span>
          <div className="chat-drawer__agent-meta">
            <span className="chat-drawer__status-dot" style={{ color: statusColor }}>
              ● {agent.status}
            </span>
            <span className="chat-drawer__module" style={{ color: moduleColor }}>
              {agent.module.toUpperCase()}
            </span>
          </div>
        </div>
        <div className="chat-drawer__header-actions">
          {busy && (
            <button
              className="chat-drawer__stop"
              onClick={() => onStop(agent.id)}
              title="Parar resposta"
            >
              ■
            </button>
          )}
          <button className="chat-drawer__close" onClick={onClose} title="Fechar">
            ✕
          </button>
        </div>
      </div>

      <div className="chat-drawer__body" ref={bodyRef}>
        {displayMessages.length === 0 && !busy && (
          <div className="chat-drawer__empty">
            Nenhuma mensagem ainda.
            <br />
            Envie um comando abaixo.
          </div>
        )}

        {displayMessages.map((msg, i) => (
          <div key={i}>
            <div className={`chat-drawer__msg chat-drawer__msg--${msg.role}`}>
              <span className="chat-drawer__msg-label">
                {msg.role === "user" ? "YOU" : agent.displayName}
              </span>
              {msg.role === "user" ? (
                <div className="chat-drawer__user-text">{msg.text}</div>
              ) : (
                <div className="chat-drawer__agent-text">
                  <MessageRenderer text={msg.text} />
                  <CopyButton text={msg.text} />
                </div>
              )}
            </div>
            {msg.diffs && msg.diffs.length > 0 && (
              <div className="inline-diff-group">
                <div className="inline-diff-group__header">
                  <span className="inline-diff-group__icon">📁</span>
                  <span className="inline-diff-group__title">
                    {msg.diffs.length} arquivo{msg.diffs.length > 1 ? "s" : ""} alterado{msg.diffs.length > 1 ? "s" : ""}
                  </span>
                  {onApproveAll && msg.diffs.some((d) => d.status === "pending") && (
                    <button
                      className="inline-diff__btn-group-action inline-diff__btn-group-action--approve"
                      onClick={onApproveAll}
                    >
                      <span className="inline-diff__btn-icon">✓✓</span>
                      Aprovar Todas
                    </button>
                  )}
                </div>
                {msg.diffs.map((d) => (
                  <InlineDiffCard
                    key={d.filePath}
                    diff={d}
                    onApprove={() => onApproveDiff?.(d.filePath)}
                    onDeny={() => onDenyDiff?.(d.filePath)}
                  />
                ))}
              </div>
            )}
          </div>
        ))}

        {isThinking && (
          <div className="chat-drawer__msg chat-drawer__msg--thinking">
            <span className="chat-drawer__msg-label">{agent.displayName}</span>
            {thinkingText ? (
              <ThinkingBlock content={thinkingText} defaultOpen />
            ) : (
              <div className="chat-drawer__thinking">
                Pensando...<span className="chat-drawer__cursor">▋</span>
              </div>
            )}
          </div>
        )}

        {isStreaming && activeResponse && (
          <div className="chat-drawer__msg chat-drawer__msg--agent">
            <span className="chat-drawer__msg-label">{agent.displayName}</span>
            <div className="chat-drawer__agent-text">
              <MessageRenderer text={activeResponse.text} />
              <span className="chat-drawer__cursor">▋</span>
            </div>
          </div>
        )}
      </div>

      <div className="chat-drawer__footer">
        <textarea
          ref={textareaRef}
          className="chat-drawer__input"
          value={input}
          onChange={(e) => { setValue(e.target.value); setHistoryIdx(-1); }}
          onKeyDown={handleKeyDown}
          placeholder={busy ? "Aguardando resposta..." : "Mensagem… (Enter envia · Shift+Enter nova linha · ↑ histórico)"}
          disabled={busy}
          rows={2}
        />
        <button
          className="chat-drawer__send"
          onClick={submit}
          disabled={!input.trim() || busy}
          title="Enviar (Enter)"
        >
          ▶
        </button>
      </div>
    </div>
  );
}
