"use client";

import type { SprintStatus } from "@/lib/types";
import { useDashboardContext } from "./AgentsProvider";

interface SprintPanelProps {
  sprint: SprintStatus | null;
}

const STATUS_COLORS: Record<string, string> = {
  done: "#00ff88",
  "in-progress": "#f39c12",
  "ready-for-dev": "#3498db",
  drafted: "#8e44ad",
  backlog: "#555",
  contexted: "#00bcd4",
  optional: "#666",
  completed: "#00ff88",
  review: "#e74c3c",
};

export function SprintPanel({ sprint }: SprintPanelProps) {
  const { updateSprint } = useDashboardContext();

  if (!sprint?.developmentStatus) {
    return (
      <div className="panel sprint-panel">
        <h3 className="panel__title">SPRINT STATUS</h3>
        <p className="panel__empty">No sprint data available</p>
      </div>
    );
  }

  const entries = Object.entries(sprint.developmentStatus);
  const epics = entries.filter(([k]) => k.startsWith("epic-") && !k.endsWith("-retrospective"));
  const stories = entries.filter(([k]) => !k.startsWith("epic-") && !k.endsWith("-retrospective"));
  const retros = entries.filter(([k]) => k.endsWith("-retrospective"));

  const doneCount = stories.filter(([, v]) => v === "done").length;
  const percent = stories.length > 0 ? Math.round((doneCount / stories.length) * 100) : 0;

  const nextStatuses: Record<string, string> = {
    backlog: "drafted",
    drafted: "ready-for-dev",
    "ready-for-dev": "in-progress",
    "in-progress": "review",
    review: "done",
  };

  return (
    <div className="panel sprint-panel">
      <h3 className="panel__title">
        SPRINT STATUS — {percent}% COMPLETE ({doneCount}/{stories.length})
      </h3>
      <div className="sprint-panel__bar">
        <div className="sprint-panel__bar-fill" style={{ width: `${percent}%` }} />
      </div>
      <div className="sprint-panel__items">
        {epics.map(([epicKey, epicStatus]) => {
          const epicNum = epicKey.replace("epic-", "");
          const epicStories = stories.filter(([k]) => k.startsWith(`${epicNum}-`));
          const retro = retros.find(([k]) => k === `${epicKey}-retrospective`);

          return (
            <div key={epicKey} className="sprint-panel__epic">
              <div className="sprint-panel__epic-header">
                <span
                  className="sprint-panel__status-dot"
                  style={{ background: STATUS_COLORS[epicStatus] ?? "#555" }}
                />
                <span className="sprint-panel__epic-name">
                  EPIC {epicNum}
                </span>
                <span className="sprint-panel__epic-status">[{epicStatus.toUpperCase()}]</span>
              </div>
              {epicStories.map(([storyKey, storyStatus]) => {
                const next = nextStatuses[storyStatus];
                return (
                  <div key={storyKey} className="sprint-panel__story">
                    <span
                      className="sprint-panel__status-dot"
                      style={{ background: STATUS_COLORS[storyStatus] ?? "#555" }}
                    />
                    <span className="sprint-panel__story-name">
                      {storyKey}
                    </span>
                    <span className="sprint-panel__story-status">
                      [{storyStatus.toUpperCase()}]
                    </span>
                    {next && (
                      <button
                        className="sprint-panel__advance-btn"
                        onClick={() => updateSprint(storyKey, next)}
                        title={`Advance to ${next}`}
                      >
                        ▶
                      </button>
                    )}
                  </div>
                );
              })}
              {retro && (
                <div className="sprint-panel__story sprint-panel__story--retro">
                  <span
                    className="sprint-panel__status-dot"
                    style={{ background: STATUS_COLORS[retro[1]] ?? "#555" }}
                  />
                  <span className="sprint-panel__story-name">retrospective</span>
                  <span className="sprint-panel__story-status">[{retro[1].toUpperCase()}]</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
