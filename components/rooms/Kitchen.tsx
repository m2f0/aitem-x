"use client";

import type { Agent } from "@/lib/types";
import { PixelAvatar } from "../PixelAvatar";

interface KitchenProps {
  agents: Agent[];
}

export function Kitchen({ agents }: KitchenProps) {
  const inRoom = agents.filter((a) => a.location === "kitchen");

  return (
    <div className="room room--kitchen">
      <h3 className="room__title">KITCHEN</h3>
      <div className="room__content">
        <div className="room__scene room__scene--kitchen">
          <div className="room__counter" />
          <div className="room__fridge" />
          <div className="room__microwave" />
          <div className="room__sink" />
          {inRoom.map((a) => (
            <div key={a.id} className="room__avatar" title={a.name}>
              <PixelAvatar agentId={a.id} size={36} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
