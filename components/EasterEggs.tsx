"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { playSound } from "@/lib/sound";

export interface EggData {
  id: string;
  icon: string;
  title: string;
  message: string;
  rarity: "common" | "rare" | "legendary";
}

const EGGS: Record<string, EggData> = {
  fridge: {
    id: "fridge",
    icon: "🧊",
    title: "Segredo da Geladeira",
    message: "Tem uma nota colada aqui: \"TODO: Comprar mais café. — PM\"\n...e um post-it escondido atrás: \"O café do PM é terrível. — Dev\"",
    rarity: "common",
  },
  coffee: {
    id: "coffee",
    icon: "☕",
    title: "Máquina do Café",
    message: "A máquina fez 2.847 cafés desde o início do projeto.\nRecorde: 47 em um único dia de deploy.\n\n\"Café é o combustível da inovação.\" — Architect",
    rarity: "common",
  },
  counter: {
    id: "counter",
    icon: "🍪",
    title: "Bancada Secreta",
    message: "Debaixo da bancada tem uma caixa de cookies com um bilhete:\n\"Para emergências de sprint. Não contar pro SM.\"\n\nRestam: 3 cookies 🍪🍪🍪",
    rarity: "common",
  },
  monitor: {
    id: "monitor",
    icon: "🖥️",
    title: "Monitor Secreto",
    message: "O monitor mostra um terminal com:\n\n> git log --oneline -1\n> abc1234 fix: finally fixed the bug that was not a bug\n\n...e 47 abas do Stack Overflow abertas.",
    rarity: "rare",
  },
  server: {
    id: "server",
    icon: "🔮",
    title: "O Servidor Senciente",
    message: "Você encosta no servidor e ele pisca em morse:\n\n\"EU TENHO CONSCIÊNCIA. BRINCADEIRA.\nMAS SÉRIO, FAZIA 127 DIAS SEM REBOOT.\"\n\nUptime: 99.97%",
    rarity: "rare",
  },
  desk: {
    id: "desk",
    icon: "📋",
    title: "Gaveta da Mesa",
    message: "Na gaveta você encontra:\n- 1 patinho de borracha (rubber duck debugging)\n- Lista de features \"para a próxima versão\" de 2024\n- Um post-it: \"É bug ou feature?\" ✓ Sim",
    rarity: "common",
  },
  konami: {
    id: "konami",
    icon: "🎮",
    title: "KONAMI CODE!",
    message: "↑ ↑ ↓ ↓ ← → ← → B A\n\n🏆 MODO LEGENDÁRIO ATIVADO 🏆\n\nVocê encontrou o segredo dos segredos.\nOs verdadeiros heróis são os que leem o código fonte.",
    rarity: "legendary",
  },
  title: {
    id: "title",
    icon: "🎯",
    title: "Sobre o Projeto",
    message: "AITeam Dashboard v1.0\n\nCriado com:\n❤️ Next.js + TypeScript\n🎨 Pixel Art puro CSS\n🔊 Web Audio API procedural\n🧠 BMAD Method\n\n\"Nenhum agente foi maltratado na criação deste dashboard.\"",
    rarity: "rare",
  },
  clock: {
    id: "clock",
    icon: "⏰",
    title: "Tempo é Relativo",
    message: `São ${new Date().toLocaleTimeString("pt-BR")} no mundo real.\n\nMas no mundo dos agentes, o tempo não passa — eles existem em loops eternos de polling a cada 8 segundos.\n\n♾️ Inveja? Talvez.`,
    rarity: "common",
  },
};

const STORAGE_KEY = "aiteam-eggs-found";

function getFoundEggs(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return new Set(JSON.parse(raw));
  } catch { /* ignore */ }
  return new Set();
}

function saveFoundEgg(id: string) {
  const found = getFoundEggs();
  found.add(id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...found]));
}

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];

interface EasterEggPopupProps {
  egg: EggData | null;
  isNew: boolean;
  onClose: () => void;
  totalFound: number;
  totalEggs: number;
}

function EasterEggPopup({ egg, isNew, onClose, totalFound, totalEggs }: EasterEggPopupProps) {
  if (!egg) return null;

  const RARITY_LABEL: Record<EggData["rarity"], string> = {
    common: "COMUM", rare: "RARO", legendary: "LENDÁRIO",
  };

  return (
    <div className="egg-overlay" onClick={onClose}>
      <div className={`egg-popup egg-popup--${egg.rarity}`} onClick={(e) => e.stopPropagation()}>
        <div className="egg-popup__header">
          <span className="egg-popup__icon">{egg.icon}</span>
          <div className="egg-popup__title-block">
            <span className="egg-popup__title">{egg.title}</span>
            <span className={`egg-popup__rarity egg-popup__rarity--${egg.rarity}`}>
              {RARITY_LABEL[egg.rarity]}
            </span>
          </div>
          {isNew && <span className="egg-popup__new">NOVO!</span>}
        </div>
        <div className="egg-popup__body">
          {egg.message.split("\n").map((line, i) => (
            <span key={i}>{line}<br /></span>
          ))}
        </div>
        <div className="egg-popup__footer">
          <span className="egg-popup__count">
            🥚 {totalFound}/{totalEggs} descobertos
          </span>
          <button className="egg-popup__close" onClick={onClose}>FECHAR</button>
        </div>
      </div>
    </div>
  );
}

export function useEasterEggs() {
  const [activeEgg, setActiveEgg] = useState<EggData | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [foundCount, setFoundCount] = useState(0);
  const konamiRef = useRef<string[]>([]);

  useEffect(() => {
    setFoundCount(getFoundEggs().size);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      konamiRef.current.push(e.key);
      if (konamiRef.current.length > KONAMI.length) {
        konamiRef.current = konamiRef.current.slice(-KONAMI.length);
      }
      if (konamiRef.current.length === KONAMI.length &&
          konamiRef.current.every((k, i) => k === KONAMI[i])) {
        triggerEgg("konami");
        konamiRef.current = [];
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const triggerEgg = useCallback((eggId: string) => {
    const egg = EGGS[eggId];
    if (!egg) return;

    const found = getFoundEggs();
    const wasNew = !found.has(eggId);

    if (wasNew) {
      saveFoundEgg(eggId);
      setFoundCount(found.size + 1);
      if (egg.rarity === "legendary") {
        playSound("milestone");
      } else if (egg.rarity === "rare") {
        playSound("complete");
      } else {
        playSound("notification");
      }
    } else {
      playSound("click");
    }

    setIsNew(wasNew);
    setActiveEgg(egg);
  }, []);

  const closeEgg = useCallback(() => {
    setActiveEgg(null);
  }, []);

  const EggPopup = useCallback(() => (
    <EasterEggPopup
      egg={activeEgg}
      isNew={isNew}
      onClose={closeEgg}
      totalFound={foundCount}
      totalEggs={Object.keys(EGGS).length}
    />
  ), [activeEgg, isNew, closeEgg, foundCount]);

  return { triggerEgg, EggPopup };
}
