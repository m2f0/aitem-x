"use client";

import type { Agent } from "@/lib/types";
import type { SprintStatus } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";

interface BottomBarProps {
  agents: Agent[];
  sprint: SprintStatus | null;
}

export function BottomBar({ agents, sprint }: BottomBarProps) {
  const { done, total, percent } = getSprintProgress(sprint);

  return (
    <footer className="bottom-bar">
      <div className="bottom-bar__avatars">
        {agents.slice(0, 10).map((agent) => (
          <div key={agent.id} className="bottom-bar__avatar" title={agent.displayName}>
            <PixelAvatar agentId={agent.id} size={24} />
            <span
              className={`bottom-bar__indicator bottom-bar__indicator--${agent.status}`}
            />
          </div>
        ))}
      </div>
      <div className="bottom-bar__sprint">
        <span className="bottom-bar__sprint-label">
          SPRINT {done}/{total}
        </span>
        <div className="bottom-bar__sprint-bar">
          <div
            className="bottom-bar__sprint-fill"
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="bottom-bar__sprint-pct">{percent}%</span>
      </div>
    </footer>
  );
}

function getSprintProgress(sprint: SprintStatus | null) {
  if (!sprint?.developmentStatus) return { done: 0, total: 0, percent: 0 };

  const stories = Object.entries(sprint.developmentStatus).filter(
    ([k]) => !k.startsWith("epic-") && !k.endsWith("-retrospective")
  );
  const total = stories.length;
  const done = stories.filter(([, v]) => v === "done").length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  return { done, total, percent };
}
