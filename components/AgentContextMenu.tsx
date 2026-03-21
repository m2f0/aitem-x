"use client";

import { useEffect, useRef, useCallback } from "react";
import type { Agent } from "@/lib/types";

export interface StructuredMenuItem {
  cmd: string;
  label: string;
  type: "workflow" | "validate-workflow" | "action";
}

interface AgentContextMenuProps {
  agent: Agent;
  items: StructuredMenuItem[];
  x: number;
  y: number;
  onCommand: (agentId: string, command: string) => void;
  onClose: () => void;
}

const TYPE_LABELS: Record<string, string> = {
  workflow: "Workflows",
  "validate-workflow": "Validações",
  action: "Ações",
};

const TYPE_ORDER: string[] = ["action", "workflow", "validate-workflow"];

export function AgentContextMenu({ agent, items, x, y, onCommand, onClose }: AgentContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  const handleClickOutside = useCallback(
    (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    },
    [onClose]
  );

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleScroll = () => onClose();

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [handleClickOutside, onClose]);

  // Clamp to viewport
  useEffect(() => {
    if (!menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (rect.right > vw) menuRef.current.style.left = `${vw - rect.width - 8}px`;
    if (rect.bottom > vh) menuRef.current.style.top = `${vh - rect.height - 8}px`;
  }, [x, y]);

  // Group items by type, in defined order
  const grouped = new Map<string, StructuredMenuItem[]>();
  for (const type of TYPE_ORDER) {
    const filtered = items.filter((i) => i.type === type);
    if (filtered.length > 0) grouped.set(type, filtered);
  }

  const handleItem = (cmd: string) => {
    onCommand(agent.id, cmd);
    onClose();
  };

  return (
    <div
      ref={menuRef}
      className="agent-ctx-menu"
      style={{ left: x, top: y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="agent-ctx-menu__header">
        <span className="agent-ctx-menu__header-icon">{agent.avatar}</span>
        {agent.displayName}
      </div>
      {Array.from(grouped.entries()).map(([type, typeItems], gi) => (
        <div key={type} className="agent-ctx-menu__section">
          {gi > 0 && <div className="agent-ctx-menu__divider" />}
          <div className="agent-ctx-menu__section-label">{TYPE_LABELS[type] ?? type}</div>
          {typeItems.map((item) => (
            <button
              key={item.cmd}
              className="agent-ctx-menu__item"
              onClick={() => handleItem(item.cmd)}
              title={item.cmd}
            >
              <span className="agent-ctx-menu__item--cmd">{item.cmd}</span>{" "}
              {item.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
