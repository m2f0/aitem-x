"use client";

import { useEffect, useState } from "react";
import { useDashboardContext } from "./AgentsProvider";
import {
  getMuted, setMuted, playSound,
  startBgm, stopBgm, isBgmPlaying, getBgmPreference,
} from "@/lib/sound";
import { APP_VERSION } from "@/lib/version";
import { ThemePicker } from "./ThemePicker";
import { useTheme } from "./ThemeProvider";
import { getThemeMeta } from "@/lib/theme";

interface TopBarProps {
  onEgg?: (eggId: string) => void;
  onOpenVault?: () => void;
}

export function TopBar({ onEgg, onOpenVault }: TopBarProps) {
  const { config } = useDashboardContext();
  const { theme } = useTheme();
  const themeMeta = getThemeMeta(theme);
  const [time, setTime] = useState("");
  const [muted, setMutedState] = useState(true);
  const [bgmOn, setBgmOn] = useState(false);

  useEffect(() => {
    setMutedState(getMuted());
    setBgmOn(isBgmPlaying());
    if (getBgmPreference() && !getMuted()) {
      startBgm();
      setBgmOn(true);
    }
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      );
    };
    updateTime();
    const id = setInterval(updateTime, 1000);
    return () => clearInterval(id);
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (next) {
      stopBgm();
      setBgmOn(false);
    } else {
      playSound("click");
    }
  };

  const toggleBgm = () => {
    if (isBgmPlaying()) {
      stopBgm();
      setBgmOn(false);
    } else {
      if (getMuted()) {
        setMuted(false);
        setMutedState(false);
      }
      startBgm();
      setBgmOn(true);
    }
  };

  return (
    <header className="top-bar">
      <span className="top-bar__title" onClick={() => onEgg?.("title")} style={{ cursor: "pointer" }}>
        {themeMeta.logo ? (
          <img src={themeMeta.logo} alt="AITEAM-X" className="top-bar__logo" draggable={false} />
        ) : (
          <>AITEAM-X Beta v{APP_VERSION}</>
        )}
      </span>
      <div className="top-bar__actions">
        <button
          className={`top-bar__bgm ${bgmOn ? "top-bar__bgm--on" : ""}`}
          onClick={toggleBgm}
          title={bgmOn ? "Parar música" : "Tocar música"}
        >
          {bgmOn ? "♫ BGM" : "♫"}
        </button>
        <button
          className={`top-bar__mute ${muted ? "top-bar__mute--off" : ""}`}
          onClick={toggleMute}
          title={muted ? "Ativar sons" : "Silenciar"}
        >
          {muted ? "♪✕" : "♪"}
        </button>
        {onOpenVault && (
          <button
            className="topbar-btn"
            onClick={onOpenVault}
            title="Memory Vault"
            aria-label="Abrir Memory Vault"
          >
            🧠
          </button>
        )}
        <ThemePicker />
        <span className="top-bar__clock" onClick={() => onEgg?.("clock")} style={{ cursor: "pointer" }}>TIME {time}</span>
      </div>
    </header>
  );
}
