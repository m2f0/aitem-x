"use client";

import { useState, useEffect, createContext, useContext, useRef, useCallback } from "react";
import { playSound } from "@/lib/sound";
import {
  MODEL_OPTIONS,
  getStoredModel,
  setStoredModel,
} from "@/lib/model-config";
import { useFilterContext } from "./FilterContext";
import type { StatusFilter, ModuleFilter } from "./FilterContext";

const ModelContext = createContext<{ modelId: string; setModelId: (id: string) => void }>({
  modelId: "",
  setModelId: () => {},
});

export const useModelSelection = () => useContext(ModelContext);

export function ModelProvider({ children }: { children: React.ReactNode }) {
  const [modelId, setModelIdState] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setModelIdState(getStoredModel());
    setMounted(true);
  }, []);

  const setModelId = (id: string) => {
    setStoredModel(id);
    setModelIdState(id);
    playSound("click");
  };

  return (
    <ModelContext.Provider value={{ modelId: mounted ? modelId : "", setModelId }}>
      {children}
    </ModelContext.Provider>
  );
}

type OpenMenu = "modelo" | "status" | "modulo" | null;

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "Todos",
  working: "Trabalhando",
};

const MODULE_LABELS_PT: Record<ModuleFilter, string> = {
  all: "Todos",
  core: "CORE",
  bmm: "BMM",
  bmgd: "BMGD",
  bmb: "BMB",
};

export function ModelBar() {
  const { modelId, setModelId } = useModelSelection();
  const {
    statusFilter,
    moduleFilter,
    setStatusFilter,
    setModuleFilter,
    filteredAgents,
    totalCount,
  } = useFilterContext();

  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [hoverIndex, setHoverIndex] = useState(-1);
  const barRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => {
    setOpenMenu(null);
    setHoverIndex(-1);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [closeMenu]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (openMenu && e.key === "Escape") {
        closeMenu();
        e.preventDefault();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openMenu, closeMenu]);

  const getOptionsCount = () => {
    if (openMenu === "modelo") return MODEL_OPTIONS.length;
    if (openMenu === "status") return 2;
    if (openMenu === "modulo") return Object.keys(MODULE_LABELS_PT).length;
    return 0;
  };

  const handleDropdownKey = (e: React.KeyboardEvent, menu: OpenMenu) => {
    if (!openMenu || openMenu !== menu) return;
    const n = getOptionsCount();
    if (n === 0) return;

    if (e.key === "Escape") {
      closeMenu();
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHoverIndex((i) => (i < n - 1 ? i + 1 : 0));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHoverIndex((i) => (i <= 0 ? n - 1 : i - 1));
      return;
    }
    if (e.key === "Enter" && hoverIndex >= 0) {
      e.preventDefault();
      if (menu === "modelo") handleModelSelect(MODEL_OPTIONS[hoverIndex]?.id ?? "");
      if (menu === "status") handleStatusFilter(hoverIndex === 0 ? "all" : "working");
      if (menu === "modulo") {
        const keys = Object.keys(MODULE_LABELS_PT) as ModuleFilter[];
        handleModuleFilter(keys[hoverIndex] ?? "all");
      }
      return;
    }
  };

  useEffect(() => {
    setHoverIndex(openMenu ? 0 : -1);
  }, [openMenu]);

  const toggleMenu = (menu: OpenMenu) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const handleStatusFilter = (f: StatusFilter) => {
    setStatusFilter(f);
    playSound("click");
    closeMenu();
  };

  const handleModuleFilter = (f: ModuleFilter) => {
    setModuleFilter(f);
    playSound("click");
    closeMenu();
  };

  const handleModelSelect = (id: string) => {
    setModelId(id);
    playSound("click");
    closeMenu();
  };

  const currentModelLabel = MODEL_OPTIONS.find((o) => o.id === modelId)?.label ?? "Padrão (Cursor)";
  const statusValueLabel = `${STATUS_LABELS[statusFilter]} (${filteredAgents.length}/${totalCount})`;

  return (
    <div className="model-bar model-bar--office" ref={barRef} role="toolbar" aria-label="Filtros e modelo">
      <div
        className={`model-bar__menu-item ${openMenu === "modelo" ? "model-bar__menu-item--open" : ""}`}
        onClick={() => toggleMenu("modelo")}
        onKeyDown={(e) => (openMenu === "modelo" ? handleDropdownKey(e, "modelo") : e.key === "Enter" && toggleMenu("modelo"))}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={openMenu === "modelo"}
        aria-label={`Modelo: ${currentModelLabel}`}
        title="Selecionar modelo de IA para os agentes"
      >
        <span className="model-bar__menu-label">Modelo</span>
        <span className="model-bar__menu-value">{currentModelLabel}</span>
        <span className={`model-bar__menu-arrow ${openMenu === "modelo" ? "model-bar__menu-arrow--open" : ""}`} aria-hidden>▼</span>
        {openMenu === "modelo" && (
          <div className="model-bar__dropdown" role="listbox">
            {MODEL_OPTIONS.map((opt, i) => (
              <button
                key={opt.id || "default"}
                role="option"
                aria-selected={modelId === opt.id}
                className={`model-bar__dropdown-item ${modelId === opt.id ? "model-bar__dropdown-item--active" : ""} ${hoverIndex === i ? "model-bar__dropdown-item--hovered" : ""}`}
                onClick={(e) => { e.stopPropagation(); handleModelSelect(opt.id); }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        className={`model-bar__menu-item ${openMenu === "status" ? "model-bar__menu-item--open" : ""} ${statusFilter !== "all" ? "model-bar__menu-item--filtered" : ""}`}
        onClick={() => toggleMenu("status")}
        onKeyDown={(e) => (openMenu === "status" ? handleDropdownKey(e, "status") : e.key === "Enter" && toggleMenu("status"))}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={openMenu === "status"}
        aria-label={`Status: ${STATUS_LABELS[statusFilter]}`}
        title="Filtrar agentes por status"
      >
        <span className="model-bar__menu-label">Status</span>
        <span className="model-bar__menu-value">{statusValueLabel}</span>
        <span className={`model-bar__menu-arrow ${openMenu === "status" ? "model-bar__menu-arrow--open" : ""}`} aria-hidden>▼</span>
        {openMenu === "status" && (
          <div className="model-bar__dropdown" role="listbox">
            <button
              role="option"
              aria-selected={statusFilter === "all"}
              className={`model-bar__dropdown-item ${statusFilter === "all" ? "model-bar__dropdown-item--active" : ""} ${hoverIndex === 0 ? "model-bar__dropdown-item--hovered" : ""}`}
              onClick={(e) => { e.stopPropagation(); handleStatusFilter("all"); }}
            >
              Todos
            </button>
            <button
              role="option"
              aria-selected={statusFilter === "working"}
              className={`model-bar__dropdown-item ${statusFilter === "working" ? "model-bar__dropdown-item--active" : ""} ${hoverIndex === 1 ? "model-bar__dropdown-item--hovered" : ""}`}
              onClick={(e) => { e.stopPropagation(); handleStatusFilter("working"); }}
            >
              Trabalhando
            </button>
          </div>
        )}
      </div>

      <div
        className={`model-bar__menu-item ${openMenu === "modulo" ? "model-bar__menu-item--open" : ""} ${moduleFilter !== "all" ? "model-bar__menu-item--filtered" : ""}`}
        onClick={() => toggleMenu("modulo")}
        onKeyDown={(e) => (openMenu === "modulo" ? handleDropdownKey(e, "modulo") : e.key === "Enter" && toggleMenu("modulo"))}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={openMenu === "modulo"}
        aria-label={`Módulo: ${MODULE_LABELS_PT[moduleFilter]}`}
        title="Filtrar agentes por módulo BMAD"
      >
        <span className="model-bar__menu-label">Módulo</span>
        <span className="model-bar__menu-value">{MODULE_LABELS_PT[moduleFilter]}</span>
        <span className={`model-bar__menu-arrow ${openMenu === "modulo" ? "model-bar__menu-arrow--open" : ""}`} aria-hidden>▼</span>
        {openMenu === "modulo" && (
          <div className="model-bar__dropdown" role="listbox">
            {(Object.entries(MODULE_LABELS_PT) as [ModuleFilter, string][]).map(([key, label], i) => (
              <button
                key={key}
                role="option"
                aria-selected={moduleFilter === key}
                className={`model-bar__dropdown-item ${moduleFilter === key ? "model-bar__dropdown-item--active" : ""} ${hoverIndex === i ? "model-bar__dropdown-item--hovered" : ""}`}
                onClick={(e) => { e.stopPropagation(); handleModuleFilter(key); }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
