"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import type { AgentResponse, ConversationMessage } from "./MainContent";

interface SpeechBubbleOverlayProps {
  responses: Map<string, AgentResponse>;
  conversations: Map<string, ConversationMessage[]>;
  thinkingIds: Set<string>;
  streamingIds: Set<string>;
  thinkingTexts: Map<string, string>;
  onDismiss: (agentId: string) => void;
  onReply: (agentId: string, message: string) => void;
  onFocus: (agentId: string) => void;
}

interface AgentRect {
  cx: number;
  top: number;
  bottom: number;
}

function getAgentRect(agentId: string): AgentRect | null {
  const el = document.querySelector(`[data-agent-id="${agentId}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { cx: r.left + r.width / 2, top: r.top, bottom: r.bottom };
}

const BUBBLE_W = 380;
const BUBBLE_MAX_H = 400;
const GAP = 8;
const EDGE = 8;

function ReplyInput({ agentId, disabled, onReply }: {
  agentId: string;
  disabled: boolean;
  onReply: (id: string, msg: string) => void;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onReply(agentId, trimmed);
    setValue("");
  };

  return (
    <div className="speech-overlay__reply">
      <input
        ref={inputRef}
        className="speech-overlay__reply-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        placeholder={disabled ? "Aguardando..." : "Responder..."}
        disabled={disabled}
      />
      <button
        className="speech-overlay__reply-send"
        onClick={submit}
        disabled={!value.trim() || disabled}
        title="Enviar"
      >
        ▶
      </button>
    </div>
  );
}

function ElapsedTimer() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  const display = min > 0 ? `${min}m ${sec}s` : `${sec}s`;

  return <span className="speech-overlay__timer">{display}</span>;
}

function ChatThread({ messages, isThinking, isStreaming, thinkingText }: {
  messages: ConversationMessage[];
  isThinking: boolean;
  isStreaming: boolean;
  thinkingText?: string;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [messages, isThinking, isStreaming]);

  return (
    <div className="speech-overlay__body" ref={bodyRef}>
      {messages.map((msg, i) => {
        const isLastAgent = msg.role === "agent" && i === messages.length - 1;
        return (
          <div key={i} className={`speech-overlay__msg speech-overlay__msg--${msg.role}`}>
            {msg.role === "user" ? (
              <div className="speech-overlay__user-msg">{msg.text}</div>
            ) : (
              <>
                <MarkdownRenderer text={msg.text} />
                {isLastAgent && isStreaming && (
                  <span className="speech-overlay__cursor" />
                )}
              </>
            )}
          </div>
        );
      })}
      {isThinking && (
        <div className="speech-overlay__msg speech-overlay__msg--agent">
          <div className="speech-overlay__thinking-status">
            <span className="speech-overlay__typing">...</span>
            <ElapsedTimer />
          </div>
          {thinkingText && (
            <div className="speech-overlay__thinking-text">{thinkingText}</div>
          )}
        </div>
      )}
    </div>
  );
}

export function SpeechBubbleOverlay({
  responses,
  conversations,
  thinkingIds,
  streamingIds,
  thinkingTexts,
  onDismiss,
  onReply,
  onFocus,
}: SpeechBubbleOverlayProps) {
  const [rects, setRects] = useState<Map<string, AgentRect>>(new Map());

  const sync = useCallback(() => {
    const next = new Map<string, AgentRect>();
    for (const [id] of responses) {
      const r = getAgentRect(id);
      if (r) next.set(id, r);
    }
    setRects(next);
  }, [responses]);

  useEffect(() => {
    sync();
    const frame = requestAnimationFrame(sync);
    window.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", sync, true);
      window.removeEventListener("resize", sync);
    };
  }, [sync]);

  if (responses.size === 0) return null;

  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;

  return (
    <>
      {Array.from(responses.entries()).map(([agentId, response]) => {
        const rect = rects.get(agentId);
        if (!rect) return null;

        const spaceAbove = rect.top - GAP;
        const spaceBelow = vh - rect.bottom - GAP;
        const placeBelow = spaceAbove < BUBBLE_MAX_H && spaceBelow > spaceAbove;

        let left = rect.cx - BUBBLE_W / 2;
        if (left < EDGE) left = EDGE;
        if (left + BUBBLE_W > vw - EDGE) left = vw - EDGE - BUBBLE_W;

        const tailLeft = Math.max(12, Math.min(rect.cx - left, BUBBLE_W - 12));
        const msgs = conversations.get(agentId) ?? [];
        const isThinking = thinkingIds.has(agentId);
        const isStreaming = streamingIds.has(agentId);

        const style: React.CSSProperties = {
          position: "fixed",
          left,
          width: BUBBLE_W,
          maxHeight: BUBBLE_MAX_H,
          zIndex: 1000 + response.order,
          display: "flex",
          flexDirection: "column",
        };

        if (placeBelow) {
          style.top = rect.bottom + GAP;
        } else {
          style.bottom = vh - rect.top + GAP;
        }

        return (
          <div
            key={agentId}
            className={`speech-overlay ${placeBelow ? "speech-overlay--below" : ""}`}
            style={style}
            onMouseDown={() => onFocus(agentId)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="speech-overlay__header">
              <span className="speech-overlay__agent">{response.agentName}</span>
              <button
                className="speech-overlay__close"
                onClick={() => onDismiss(agentId)}
                title="Close"
              >
                ✕
              </button>
            </div>
            <ChatThread messages={msgs} isThinking={isThinking} isStreaming={isStreaming} thinkingText={thinkingTexts.get(agentId)} />
            <ReplyInput agentId={agentId} disabled={isThinking || isStreaming} onReply={onReply} />
            <div
              className={`speech-overlay__tail ${placeBelow ? "speech-overlay__tail--top" : ""}`}
              style={{ left: tailLeft }}
            />
          </div>
        );
      })}
    </>
  );
}
