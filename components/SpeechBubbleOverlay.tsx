"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { MessageRenderer } from "./MessageRenderer";
import { CopyButton } from "./CopyButton";
import { ThinkingBlock } from "./ThinkingBlock";
import type { AgentResponse } from "./MainContent";
import type { ConversationMessage } from "@/lib/memory/types";

interface SpeechBubbleOverlayProps {
  responses: Map<string, AgentResponse>;
  conversations: Map<string, ConversationMessage[]>;
  thinkingIds: Set<string>;
  streamingIds: Set<string>;
  thinkingTexts: Map<string, string>;
  onDismiss: (agentId: string) => void;
  onReply: (agentId: string, message: string) => void;
  onFocus: (agentId: string) => void;
  onStop: (agentId: string) => void;
  onCloseWithHandoff: (agentId: string) => void;
}

interface AgentRect { cx: number; top: number; bottom: number }

function getAgentRect(agentId: string): AgentRect | null {
  const el = document.querySelector(`[data-agent-id="${agentId}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { cx: r.left + r.width / 2, top: r.top, bottom: r.bottom };
}

const DEFAULT_W = 380;
const DEFAULT_H = 400;
const MIN_W = 260;
const MIN_H = 180;
const GAP = 8;
const EDGE = 8;

interface BubbleSize { w: number; h: number }
type ResizeHandle = "e" | "w" | "s" | "se" | "sw";

function ReplyInput({ agentId, disabled, isEmpty, onReply }: {
  agentId: string;
  disabled: boolean;
  isEmpty: boolean;
  onReply: (id: string, msg: string) => void;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEmpty && inputRef.current) inputRef.current.focus();
  }, [isEmpty]);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onReply(agentId, trimmed);
    setValue("");
  };

  const placeholder = disabled ? "Aguardando..." : isEmpty ? "Enviar comando..." : "Responder...";

  return (
    <div className="speech-overlay__reply">
      <input
        ref={inputRef}
        className="speech-overlay__reply-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        placeholder={placeholder}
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
  return <span className="speech-overlay__timer">{min > 0 ? `${min}m ${sec}s` : `${sec}s`}</span>;
}

function ChatThread({ messages, isThinking, isStreaming, thinkingText }: {
  messages: ConversationMessage[];
  isThinking: boolean;
  isStreaming: boolean;
  thinkingText?: string;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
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
                <MessageRenderer text={msg.text} />
                {isLastAgent && isStreaming && <span className="speech-overlay__cursor" />}
                <CopyButton text={msg.text} />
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
          {thinkingText && <ThinkingBlock content={thinkingText} defaultOpen />}
        </div>
      )}
    </div>
  );
}

const CURSOR_MAP: Record<ResizeHandle, string> = {
  e: "ew-resize", w: "ew-resize", s: "ns-resize", se: "nwse-resize", sw: "nesw-resize",
};

export function SpeechBubbleOverlay({
  responses, conversations, thinkingIds, streamingIds, thinkingTexts,
  onDismiss, onReply, onFocus, onStop, onCloseWithHandoff,
}: SpeechBubbleOverlayProps) {
  const [rects, setRects] = useState<Map<string, AgentRect>>(new Map());
  const savedSizes = useRef<Map<string, BubbleSize>>(new Map());
  const bubbleRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [, forceUpdate] = useState(0);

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

  const handleResizeStart = useCallback((e: React.MouseEvent, agentId: string, handle: ResizeHandle) => {
    e.preventDefault();
    e.stopPropagation();
    onFocus(agentId);

    const el = bubbleRefs.current.get(agentId);
    if (!el) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startW = el.offsetWidth;
    const startH = el.offsetHeight;

    const calcSize = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let newW = startW;
      let newH = startH;
      if (handle === "e" || handle === "se") newW = startW + dx;
      if (handle === "w" || handle === "sw") newW = startW - dx;
      if (handle === "s" || handle === "se" || handle === "sw") newH = startH + dy;
      return { w: Math.max(MIN_W, newW), h: Math.max(MIN_H, newH) };
    };

    const onMove = (ev: MouseEvent) => {
      const size = calcSize(ev);
      savedSizes.current.set(agentId, size);
      el.style.width = `${size.w}px`;
      el.style.height = `${size.h}px`;
      el.style.maxHeight = "none";
    };

    const onUp = (ev: MouseEvent) => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      savedSizes.current.set(agentId, calcSize(ev));
      forceUpdate((n) => n + 1);
    };

    document.body.style.cursor = CURSOR_MAP[handle];
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [onFocus]);

  if (responses.size === 0) return null;

  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;

  return (
    <>
      {Array.from(responses.entries()).map(([agentId, response]) => {
        const rect = rects.get(agentId);
        if (!rect) return null;

        const saved = savedSizes.current.get(agentId);
        const bubbleW = saved?.w ?? DEFAULT_W;
        const bubbleH = saved?.h ?? DEFAULT_H;
        const spaceAbove = rect.top - GAP;
        const spaceBelow = vh - rect.bottom - GAP;
        const placeBelow = spaceAbove < bubbleH && spaceBelow > spaceAbove;

        let left = rect.cx - bubbleW / 2;
        if (left < EDGE) left = EDGE;
        if (left + bubbleW > vw - EDGE) left = vw - EDGE - bubbleW;

        const tailLeft = Math.max(12, Math.min(rect.cx - left, bubbleW - 12));
        const msgs = (conversations.get(agentId) ?? []).filter((m) => !m.internal);
        const isThinking = thinkingIds.has(agentId);
        const isStreaming = streamingIds.has(agentId);

        const style: React.CSSProperties = {
          position: "fixed",
          left,
          width: bubbleW,
          height: saved ? bubbleH : undefined,
          maxHeight: saved ? undefined : bubbleH,
          zIndex: 1000 + response.order,
          display: "flex",
          flexDirection: "column",
          overflow: "visible",
        };

        if (placeBelow) {
          style.top = rect.bottom + GAP;
        } else {
          style.bottom = vh - rect.top + GAP;
        }

        return (
          <div
            key={agentId}
            ref={(el) => { if (el) bubbleRefs.current.set(agentId, el); }}
            className={`speech-overlay ${placeBelow ? "speech-overlay--below" : ""}`}
            style={style}
            onMouseDown={() => onFocus(agentId)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="speech-overlay__header">
              <span className="speech-overlay__agent">{response.agentName}</span>
              <div className="speech-overlay__header-actions">
                {(isThinking || isStreaming) && (
                  <button className="speech-overlay__stop" onClick={() => onStop(agentId)} title="Parar">■</button>
                )}
                <button className="speech-overlay__close" onClick={() => onCloseWithHandoff(agentId)} title="Fechar">✕</button>
              </div>
            </div>
            <ChatThread messages={msgs} isThinking={isThinking} isStreaming={isStreaming} thinkingText={thinkingTexts.get(agentId)} />
            <ReplyInput agentId={agentId} disabled={isThinking || isStreaming} isEmpty={msgs.length === 0} onReply={onReply} />
            <div className={`speech-overlay__tail ${placeBelow ? "speech-overlay__tail--top" : ""}`} style={{ left: tailLeft }} />
            <div className="speech-overlay__resize speech-overlay__resize--e" onMouseDown={(e) => handleResizeStart(e, agentId, "e")} />
            <div className="speech-overlay__resize speech-overlay__resize--w" onMouseDown={(e) => handleResizeStart(e, agentId, "w")} />
            <div className="speech-overlay__resize speech-overlay__resize--s" onMouseDown={(e) => handleResizeStart(e, agentId, "s")} />
            <div className="speech-overlay__resize speech-overlay__resize--se" onMouseDown={(e) => handleResizeStart(e, agentId, "se")} />
            <div className="speech-overlay__resize speech-overlay__resize--sw" onMouseDown={(e) => handleResizeStart(e, agentId, "sw")} />
          </div>
        );
      })}
    </>
  );
}
