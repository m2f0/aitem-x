"use client";

import { useEffect, useState } from "react";
import type { Location } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";

export interface TransitionEvent {
  id: string;
  agentId: string;
  agentName: string;
  from: Location;
  to: Location;
  timestamp: number;
}

const ROOM_LABELS: Record<Location, string> = {
  conference: "CONFERENCE",
  office: "JARVIS OFFICE",
  kitchen: "KITCHEN",
  workspace: "WORKSPACE",
};

const TRANSITION_DURATION = 3500;

interface RoomTransitionProps {
  transitions: TransitionEvent[];
  onDone: (id: string) => void;
}

export function RoomTransition({ transitions, onDone }: RoomTransitionProps) {
  if (transitions.length === 0) return null;

  return (
    <div className="room-transition-container">
      {transitions.map((t) => (
        <TransitionBanner key={t.id} transition={t} onDone={onDone} />
      ))}
    </div>
  );
}

function TransitionBanner({ transition, onDone }: { transition: TransitionEvent; onDone: (id: string) => void }) {
  const [phase, setPhase] = useState<"enter" | "walk" | "exit">("enter");

  useEffect(() => {
    const walkTimer = setTimeout(() => setPhase("walk"), 200);
    const exitTimer = setTimeout(() => setPhase("exit"), TRANSITION_DURATION - 500);
    const doneTimer = setTimeout(() => onDone(transition.id), TRANSITION_DURATION);
    return () => {
      clearTimeout(walkTimer);
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, [transition.id, onDone]);

  return (
    <div className={`room-transition room-transition--${phase}`}>
      <div className="room-transition__walker">
        <PixelAvatar agentId={transition.agentId} sizeVar="mini" animation="none" />
      </div>
      <div className="room-transition__info">
        <span className="room-transition__name">{transition.agentName}</span>
        <span className="room-transition__route">
          {ROOM_LABELS[transition.from]} → {ROOM_LABELS[transition.to]}
        </span>
      </div>
      <div className="room-transition__footprints">
        <span className="room-transition__step room-transition__step--1">·</span>
        <span className="room-transition__step room-transition__step--2">·</span>
        <span className="room-transition__step room-transition__step--3">·</span>
      </div>
    </div>
  );
}
