"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "./ThemeProvider";
import { THEMES, type ThemeId } from "@/lib/theme";

const THEME_PREVIEWS: Record<ThemeId, { colors: string[]; icon: string }> = {
  "pixel-bots": {
    colors: ["#1a1a2e", "#e94560", "#00ff88", "#533483"],
    icon: "🤖",
  },
  chibi: {
    colors: ["#2a1f3d", "#ff8fa3", "#7dffb3", "#b388cc"],
    icon: "🌸",
  },
  hybrid: {
    colors: ["#0d1117", "#3b82f6", "#22d3ee", "#475569"],
    icon: "⚡",
  },
  teams: {
    colors: ["#1f1f1f", "#6264a7", "#6bb700", "#292929"],
    icon: "💼",
  },
};

export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div className="theme-picker" ref={ref}>
      <button
        className="theme-picker__trigger"
        onClick={() => setOpen(!open)}
        title="Trocar tema visual"
        aria-label="Trocar tema visual"
      >
        🎨
      </button>
      {open && (
        <div className="theme-picker__popover">
          <span className="theme-picker__header">Tema Visual</span>
          {THEMES.map((t) => {
            const preview = THEME_PREVIEWS[t.id];
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                className={`theme-picker__card ${active ? "theme-picker__card--active" : ""}`}
                onClick={() => {
                  setTheme(t.id);
                  setOpen(false);
                }}
              >
                <span className="theme-picker__card-icon">{preview.icon}</span>
                <div className="theme-picker__card-info">
                  <span className="theme-picker__card-name">{t.label}</span>
                  <span className="theme-picker__card-desc">{t.description}</span>
                </div>
                <div className="theme-picker__card-colors">
                  {preview.colors.map((c, i) => (
                    <span
                      key={i}
                      className="theme-picker__swatch"
                      style={{ background: c }}
                    />
                  ))}
                </div>
                {active && <span className="theme-picker__card-check">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
