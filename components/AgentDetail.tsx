"use client";

import type { Agent, BmadWorkflow, SprintStatus } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";

const MODULE_COLORS: Record<string, string> = {
  core: "#9b59b6",
  bmm: "#3498db",
  bmgd: "#e74c3c",
  bmb: "#f39c12",
};

const STATUS_EMOJI: Record<string, string> = {
  working: "⚡",
  idle: "💤",
  offline: "❌",
  "in-meeting": "🗣",
};

interface AgentDetailProps {
  agent: Agent;
  workflows: BmadWorkflow[];
  sprint: SprintStatus | null;
  onClose: () => void;
}

export function AgentDetail({ agent, workflows, sprint, onClose }: AgentDetailProps) {
  const moduleColor = MODULE_COLORS[agent.module] ?? "#888";
  const agentWorkflows = workflows.filter((w) =>
    agent.assignedWorkflows.includes(w.name)
  );

  const agentStories = sprint?.developmentStatus
    ? Object.entries(sprint.developmentStatus).filter(
        ([k]) => !k.startsWith("epic-") && !k.endsWith("-retrospective")
      )
    : [];

  return (
    <div className="agent-detail-overlay" onClick={onClose}>
      <div className="agent-detail" onClick={(e) => e.stopPropagation()}>
        <button className="agent-detail__close" onClick={onClose}>
          ✕
        </button>
        <div className="agent-detail__header">
          <PixelAvatar agentId={agent.id} sizeVar="detail" />
          <div className="agent-detail__title-block">
            <h3 className="agent-detail__name">{agent.displayName}</h3>
            <span className="agent-detail__title">{agent.title}</span>
            <span
              className="agent-detail__module-badge"
              style={{ color: moduleColor, borderColor: moduleColor }}
            >
              {agent.module.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="agent-detail__meta">
          <div className="agent-detail__row">
            <span>Status:</span>
            <span>
              {STATUS_EMOJI[agent.status]} {agent.status.toUpperCase()}
            </span>
          </div>
          <div className="agent-detail__row">
            <span>Role:</span>
            <span>{agent.role}</span>
          </div>
          <div className="agent-detail__row">
            <span>Location:</span>
            <span>{agent.location.toUpperCase()}</span>
          </div>
          {agent.currentStory && (
            <div className="agent-detail__row">
              <span>Current Story:</span>
              <span>{agent.currentStory}</span>
            </div>
          )}
          {agent.progress !== undefined && (
            <div className="agent-detail__row">
              <span>Progress:</span>
              <span>{agent.progress}%</span>
            </div>
          )}
        </div>

        <div className="agent-detail__section">
          <h4>ASSIGNED WORKFLOWS ({agentWorkflows.length})</h4>
          {agentWorkflows.length === 0 ? (
            <p className="panel__empty">No workflows assigned</p>
          ) : (
            <ul className="agent-detail__workflow-list">
              {agentWorkflows.map((w) => (
                <li key={w.name} className="agent-detail__workflow-item">
                  <span className="agent-detail__workflow-name">{w.name}</span>
                  <span className="agent-detail__workflow-desc">
                    {w.description.length > 60
                      ? w.description.slice(0, 60) + "..."
                      : w.description}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
