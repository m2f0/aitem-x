"use client";

import { useEffect, useRef, useState } from "react";
import { useDashboardContext } from "./AgentsProvider";
import {
  getMuted, setMuted, playSound,
  startBgm, stopBgm, isBgmPlaying, getBgmPreference,
} from "@/lib/sound";
import { APP_VERSION } from "@/lib/version";
import { ThemePicker } from "./ThemePicker";
import { useTheme } from "./ThemeProvider";
import { getThemeMeta } from "@/lib/theme";
import { useVersionCheck } from "@/hooks/useVersionCheck";
import { UpdateModal } from "./UpdateModal";

interface TopBarProps {
  onEgg?: (eggId: string) => void;
  onOpenVault?: () => void;
}

export function TopBar({ onEgg, onOpenVault }: TopBarProps) {
  const { config } = useDashboardContext();
  const { theme } = useTheme();
  const themeMeta = getThemeMeta(theme);
  const { info: versionInfo, /* showBanner, */ dismiss: dismissUpdate } = useVersionCheck();
  const showBanner = false;
  const [time, setTime] = useState("");
  const [muted, setMutedState] = useState(true);
  const [bgmOn, setBgmOn] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const helpRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!helpOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) setHelpOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [helpOpen]);

  return (
    <>
    <header className="top-bar">
      <span className="top-bar__title" onClick={() => onEgg?.("title")} style={{ cursor: "pointer" }}>
        {themeMeta.logo ? (
          <img src={themeMeta.logo} alt="4AITEAM-X" className="top-bar__logo" draggable={false} />
        ) : (
          <>4AITEAM-X Beta v{APP_VERSION}</>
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
        <div className="help-menu" ref={helpRef}>
          <button
            className="topbar-btn"
            onClick={() => { setHelpOpen((v) => !v); playSound("click"); }}
            title="Ajuda"
            aria-label="Menu de ajuda"
          >
            ❓
          </button>
          {helpOpen && (
            <div className="help-menu__dropdown">
              <button
                className="help-menu__item"
                onClick={() => { window.location.href = "/setup"; }}
              >
                ⚙️ Setup
              </button>
              <button
                className="help-menu__item"
                onClick={() => { window.open("https://github.com/INOSX/AITeam#readme", "_blank"); setHelpOpen(false); }}
              >
                📖 Documentação
              </button>
              <button
                className="help-menu__item"
                onClick={() => { window.open("https://github.com/INOSX/AITeam/issues", "_blank"); setHelpOpen(false); }}
              >
                🐛 Reportar Bug
              </button>
              <div className="help-menu__divider" />
              <span className="help-menu__version">v{APP_VERSION}</span>
            </div>
          )}
        </div>
        <span className="top-bar__clock" onClick={() => onEgg?.("clock")} style={{ cursor: "pointer" }}>TIME {time}</span>
      </div>
    </header>
    {showBanner && versionInfo && (
      <div className="update-banner">
        <span
          className="update-banner__text"
          onClick={() => setShowUpdateModal(true)}
          style={{ cursor: "pointer" }}
          role="button"
          tabIndex={0}
        >
          Nova versao disponivel: <strong>v{versionInfo.latest}</strong> (atual: v{versionInfo.current})
        </span>
        <button
          className="update-banner__action"
          onClick={() => setShowUpdateModal(true)}
        >
          Atualizar
        </button>
        <button className="update-banner__dismiss" onClick={dismissUpdate} title="Dispensar">
          ✕
        </button>
      </div>
    )}
    {showUpdateModal && versionInfo && (
      <UpdateModal
        currentVersion={versionInfo.current}
        latestVersion={versionInfo.latest}
        onClose={() => setShowUpdateModal(false)}
      />
    )}
    </>
  );
}
