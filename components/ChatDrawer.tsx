"use client";

import { useState, useRef, useEffect } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import type { Agent } from "@/lib/types";
import type { AgentResponse } from "./MainContent";
import type { ConversationMessage } from "@/lib/memory/types";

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
}: ChatDrawerProps) {
  const [input, setValue] = useState("");
  const [inputHistory, setInputHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const bodyRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const busy = isThinking || isStreaming;
  const moduleColor = getModuleColor(agent.module);
  const statusColor = getStatusColor(agent.status);

  // Scroll to bottom when conversation or streaming updates
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [conversation, isThinking, activeResponse?.text]);

  // Focus input on agent change
  useEffect(() => {
    if (!busy) textareaRef.current?.focus();
  }, [agent.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    const text = input.trim();
    if (!text || busy) return;
    setInputHistory((prev) => [text, ...prev.slice(0, 49)]);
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

  // Filter internal messages (handoff summaries etc.)
  const visible = conversation.filter((m) => !m.internal);

  return (
    <div className="chat-drawer">
      {/* Header */}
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

      {/* Conversation body */}
      <div className="chat-drawer__body" ref={bodyRef}>
        {visible.length === 0 && !busy && (
          <div className="chat-drawer__empty">
            Nenhuma mensagem ainda.
            <br />
            Envie um comando abaixo.
          </div>
        )}

        {visible.map((msg, i) => (
          <div key={i} className={`chat-drawer__msg chat-drawer__msg--${msg.role}`}>
            <span className="chat-drawer__msg-label">
              {msg.role === "user" ? "YOU" : agent.displayName}
            </span>
            {msg.role === "user" ? (
              <div className="chat-drawer__user-text">{msg.text}</div>
            ) : (
              <div className="chat-drawer__agent-text">
                <MarkdownRenderer text={msg.text} />
              </div>
            )}
          </div>
        ))}

        {/* Thinking indicator */}
        {isThinking && (
          <div className="chat-drawer__msg chat-drawer__msg--thinking">
            <span className="chat-drawer__msg-label">{agent.displayName}</span>
            <div className="chat-drawer__thinking">
              {thinkingText || "Pensando..."}
              <span className="chat-drawer__cursor">▋</span>
            </div>
          </div>
        )}

        {/* Streaming response */}
        {isStreaming && activeResponse && (
          <div className="chat-drawer__msg chat-drawer__msg--agent">
            <span className="chat-drawer__msg-label">{agent.displayName}</span>
            <div className="chat-drawer__agent-text">
              <MarkdownRenderer text={activeResponse.text} />
              <span className="chat-drawer__cursor">▋</span>
            </div>
          </div>
        )}
      </div>

      {/* Input footer */}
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
