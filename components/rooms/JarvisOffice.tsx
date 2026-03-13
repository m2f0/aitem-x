"use client";

import type { Agent } from "@/lib/types";
import { PixelAvatar } from "../PixelAvatar";

interface JarvisOfficeProps {
  agents: Agent[];
}

export function JarvisOffice({ agents }: JarvisOfficeProps) {
  const inRoom = agents.filter((a) => a.location === "office");

  return (
    <div className="room room--office">
      <h3 className="room__title">JARVIS OFFICE</h3>
      <div className="room__content">
        <div className="room__scene room__scene--office">
          <div className="room__desk room__desk--triple">
            <div className="room__monitor" />
            <div className="room__monitor" />
            <div className="room__monitor" />
          </div>
          <div className="room__server" />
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
