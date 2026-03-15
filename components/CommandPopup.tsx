"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { Agent } from "@/lib/types";

interface PopupPosition {
  top?: number;
  bottom?: number;
  left: number;
  direction: "above" | "below";
}

interface CommandPopupProps {
  agents: Agent[];
  anchorRect: DOMRect;
  containerRect: DOMRect;
  onSend: (command: string, agents: Agent[]) => void;
  onClose: () => void;
  zIndex?: number;
}

export function CommandPopup({
  agents,
  anchorRect,
  containerRect,
  onSend,
  onClose,
  zIndex = 200,
}: CommandPopupProps) {
  const [command, setCommand] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (command.trim()) {
      onSend(command.trim(), agents);
      setCommand("");
    }
  };

  const pos = calcPosition(anchorRect, containerRect);
  const names = agents.map((a) => a.displayName).join(", ");

  const style: React.CSSProperties = {
    position: "fixed",
    left: pos.left,
    zIndex,
    ...(pos.direction === "above"
      ? { bottom: window.innerHeight - (pos.top ?? 0) }
      : { top: pos.top }),
  };

  return (
    <div ref={popupRef} className="cmd-popup" style={style}>
      <div className="cmd-popup__header">
        <span className="cmd-popup__target">
          {agents.length === 1 ? names : `${agents.length} AGENTS`}
        </span>
        <button className="cmd-popup__close" onClick={onClose}>✕</button>
      </div>
      {agents.length > 1 && (
        <div className="cmd-popup__agents-list">{names}</div>
      )}
      <form onSubmit={handleSubmit} className="cmd-popup__form">
        <input
          ref={inputRef}
          className="cmd-popup__input"
          type="text"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          placeholder="Type command..."
        />
        <button className="cmd-popup__send" type="submit" disabled={!command.trim()}>
          ▶
        </button>
      </form>
    </div>
  );
}

function calcPosition(anchor: DOMRect, container: DOMRect): { top: number; left: number; direction: "above" | "below" } {
  const anchorCenterX = anchor.left + anchor.width / 2;
  const popupWidth = 280;
  let left = anchorCenterX - popupWidth / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - popupWidth - 8));

  const spaceBelow = window.innerHeight - anchor.bottom;
  const spaceAbove = anchor.top;
  const popupHeight = 100;

  if (spaceBelow >= popupHeight + 8) {
    return { top: anchor.bottom + 6, left, direction: "below" };
  }
  return { top: anchor.top - 6, left, direction: "above" };
}
