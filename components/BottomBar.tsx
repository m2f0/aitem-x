"use client";

import { useRef, useEffect, useMemo } from "react";
import type { SprintStatus } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";
import { playSound } from "@/lib/sound";
import { useFilterContext } from "./FilterContext";

interface BottomBarProps {
  sprint: SprintStatus | null;
}

export function BottomBar({ sprint }: BottomBarProps) {
  const { filteredAgents: agents } = useFilterContext();
  const { done, total, percent, stories } = getSprintProgress(sprint);
  const prevDoneRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevDoneRef.current === null) {
      prevDoneRef.current = done;
      return;
    }
    if (done > prevDoneRef.current) {
      if (percent === 100) {
        playSound("milestone");
      } else {
        playSound("levelup");
      }
    }
    prevDoneRef.current = done;
  }, [done, percent]);

  const checkpoints = useMemo(() => {
    if (total === 0) return [];
    return stories.map((s, i) => ({
      key: s.key,
      done: s.done,
      position: ((i + 1) / (total + 1)) * 100,
    }));
  }, [stories, total]);

  const partyPosition = total > 0 ? (done / (total + 1)) * 100 : 0;
  const bossDefeated = percent === 100;

  return (
    <footer className="bottom-bar">
      <div className="bottom-bar__avatars">
        {agents.slice(0, 8).map((agent) => (
          <div key={agent.id} className="bottom-bar__avatar" title={agent.displayName}>
            <PixelAvatar agentId={agent.id} sizeVar="bar" animation="none" />
            <span
              className={`bottom-bar__indicator bottom-bar__indicator--${agent.status}`}
            />
          </div>
        ))}
      </div>

      <div className="sprint-journey">
        <span className="sprint-journey__label">SPRINT</span>

        <div className="sprint-journey__map">
          {/* Path line */}
          <div className="sprint-journey__path" />
          <div className="sprint-journey__path-done" style={{ width: `${partyPosition}%` }} />

          {/* Start flag */}
          <div className="sprint-journey__start" title="Sprint Start">
            ⚑
          </div>

          {/* Checkpoints */}
          {checkpoints.map((cp) => (
            <div
              key={cp.key}
              className={`sprint-journey__checkpoint ${cp.done ? "sprint-journey__checkpoint--done" : ""}`}
              style={{ left: `${cp.position}%` }}
              title={cp.key}
            >
              {cp.done ? "✦" : "○"}
            </div>
          ))}

          {/* Party (player avatar group) */}
          <div
            className="sprint-journey__party"
            style={{ left: `${partyPosition}%` }}
          >
            <span className="sprint-journey__party-icon">⚔</span>
          </div>

          {/* Boss at the end */}
          <div
            className={`sprint-journey__boss ${bossDefeated ? "sprint-journey__boss--defeated" : ""}`}
            title="Sprint Review"
          >
            {bossDefeated ? "💀" : "👾"}
          </div>
        </div>

        <span className="sprint-journey__stats">
          {done}/{total} <span className="sprint-journey__pct">{percent}%</span>
        </span>
      </div>

      <div className="bottom-bar__credits">
        <span className="bottom-bar__credits-powered">
          Powered by{" "}
          <a href="https://inosx.com" target="_blank" rel="noopener noreferrer" className="bottom-bar__credits-link">INOSX</a>
          {" "}·{" "}
          <a href="https://github.com/bmad-method" target="_blank" rel="noopener noreferrer" className="bottom-bar__credits-link">BMAD Method</a>
        </span>
        <span className="bottom-bar__credits-sep">|</span>
        <span className="bottom-bar__credits-thanks">
          Inspirado por{" "}
          <span className="bottom-bar__credits-project">ClawValt</span>
          {" "}&amp;{" "}
          <span className="bottom-bar__credits-project">OpenClaw</span>
        </span>
      </div>
    </footer>
  );
}

function getSprintProgress(sprint: SprintStatus | null) {
  if (!sprint?.developmentStatus) return { done: 0, total: 0, percent: 0, stories: [] as { key: string; done: boolean }[] };

  const entries = Object.entries(sprint.developmentStatus).filter(
    ([k]) => !k.startsWith("epic-") && !k.endsWith("-retrospective")
  );
  const total = entries.length;
  const doneCount = entries.filter(([, v]) => v === "done").length;
  const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const stories = entries.map(([k, v]) => ({ key: k, done: v === "done" }));

  return { done: doneCount, total, percent, stories };
}
