"use client";

import { useEffect, useState } from "react";
import { useTheme } from "./ThemeProvider";
import { getAgentImagePath, getAvatarSize, type AvatarSizeVar } from "@/lib/theme";

export type AvatarAnimation = "idle" | "typing" | "sipping" | "thinking" | "none";

interface PixelAvatarProps {
  agentId: string;
  /** Fixed pixel size (legacy). Prefer `sizeVar` for theme-aware sizing. */
  size?: number;
  /** Semantic size context — reads the CSS variable for the active theme. */
  sizeVar?: AvatarSizeVar;
  className?: string;
  animation?: AvatarAnimation;
}

const COLORS: Record<string, string> = {
  "bmad-master": "#9b59b6",
  "bmad-builder": "#e67e22",
  analyst: "#3498db",
  pm: "#2ecc71",
  architect: "#e74c3c",
  "ux-designer": "#e91e63",
  sm: "#f39c12",
  dev: "#00bcd4",
  tea: "#1abc9c",
  "tech-writer": "#8e44ad",
  "game-architect": "#c0392b",
  "game-designer": "#d35400",
  "game-dev": "#16a085",
  "game-scrum-master": "#2980b9",
  atlas: "#4a90d9",
  clavd: "#9b59b6",
  clip: "#e74c3c",
  closer: "#f39c12",
  nova: "#9b59b6",
  oracle: "#1abc9c",
  pixel: "#e91e63",
  sage: "#3498db",
  scribe: "#8e44ad",
  sentinel: "#c0392b",
  trendy: "#e91e63",
  vibe: "#00bcd4",
  jarvis: "#607d8b",
};

export function PixelAvatar({ agentId, size, sizeVar, className = "", animation = "idle" }: PixelAvatarProps) {
  const { theme } = useTheme();
  const [imgError, setImgError] = useState(false);
  const [resolvedSize, setResolvedSize] = useState(() => size ?? (sizeVar ? 32 : 32));
  const imageSrc = getAgentImagePath(theme, agentId);

  useEffect(() => {
    if (sizeVar) {
      setResolvedSize(getAvatarSize(sizeVar));
    } else if (size) {
      setResolvedSize(size);
    }
  }, [sizeVar, size, theme]);

  useEffect(() => {
    setImgError(false);
  }, [theme]);

  const animClass = animation !== "none" ? `pixel-avatar--${animation}` : "";
  const classes = `pixel-avatar ${animClass} ${className}`.trim();

  if (imageSrc && !imgError) {
    return (
      <img
        src={imageSrc}
        alt={agentId}
        width={resolvedSize}
        height={resolvedSize}
        className={classes}
        style={{ imageRendering: "auto", objectFit: "cover" }}
        onError={() => setImgError(true)}
        draggable={false}
      />
    );
  }

  return <SvgAvatar agentId={agentId} size={resolvedSize} className={classes} />;
}

function SvgAvatar({ agentId, size, className }: { agentId: string; size: number; className: string }) {
  const color = COLORS[agentId] ?? "#00ff88";
  const dark = adjustColor(color, -30);

  const pattern = [
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 1, 2, 2, 2, 2, 1, 0],
    [0, 1, 2, 2, 2, 2, 1, 0],
    [1, 2, 2, 2, 2, 2, 2, 1],
    [1, 2, 2, 2, 2, 2, 2, 1],
    [1, 2, 0, 2, 2, 0, 2, 1],
    [1, 2, 2, 0, 0, 2, 2, 1],
    [0, 1, 1, 1, 1, 1, 1, 0],
  ];

  const getFill = (v: number) => {
    if (v === 0) return "transparent";
    if (v === 1) return dark;
    return color;
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      className={className}
      style={{ imageRendering: "pixelated" }}
    >
      {pattern.map((row, y) =>
        row.map((v, x) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={1}
            height={1}
            fill={getFill(v)}
          />
        ))
      )}
    </svg>
  );
}

function adjustColor(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amount));
  return `#${(0x1000000 + r * 0x10000 + g * 0x100 + b).toString(16).slice(1)}`;
}
