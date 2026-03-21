"use client";

import { useState, useEffect, createContext, useContext, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { playSound } from "@/lib/sound";
import {
  MODEL_OPTIONS,
  BRIDGE_MODEL_ID,
  ACP_MODEL_PREFIX,
  isAcpModel,
  getStoredModel,
  setStoredModel,
} from "@/lib/model-config";
import { useFilterContext } from "./FilterContext";
import type { StatusFilter, ModuleFilter } from "./FilterContext";

interface AcpModelInfo {
  id: string;
  name: string;
  description: string;
}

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

function getDisplayLabel(modelId: string, acpModels: AcpModelInfo[]): string {
  if (modelId.startsWith(ACP_MODEL_PREFIX)) {
    const slug = modelId.slice(ACP_MODEL_PREFIX.length);
    const found = acpModels.find((m) => m.id === slug);
    return found ? `ACP: ${found.name}` : `ACP: ${slug}`;
  }
  if (modelId === BRIDGE_MODEL_ID) return "Cursor ACP (Auto)";
  return MODEL_OPTIONS.find((o) => o.id === modelId)?.label ?? "Padrão (Cursor)";
}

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
  const [acpSubmenuOpen, setAcpSubmenuOpen] = useState(false);
  const [acpModels, setAcpModels] = useState<AcpModelInfo[]>([]);
  const [acpLoading, setAcpLoading] = useState(false);
  const [acpHoverIndex, setAcpHoverIndex] = useState(-1);
  const [submenuPos, setSubmenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const barRef = useRef<HTMLDivElement>(null);
  const acpItemRef = useRef<HTMLDivElement>(null);
  const acpFetched = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleSubmenuClose = useCallback(() => {
    cancelCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setAcpSubmenuOpen(false);
      setAcpHoverIndex(-1);
    }, 200);
  }, [cancelCloseTimer]);

  const openSubmenu = useCallback(() => {
    cancelCloseTimer();
    if (acpItemRef.current) {
      const rect = acpItemRef.current.getBoundingClientRect();
      setSubmenuPos({ top: rect.top, left: rect.right + 2 });
    }
    setAcpSubmenuOpen(true);
  }, [cancelCloseTimer]);

  const closeMenu = useCallback(() => {
    setOpenMenu(null);
    setHoverIndex(-1);
    setAcpSubmenuOpen(false);
    setAcpHoverIndex(-1);
    cancelCloseTimer();
  }, [cancelCloseTimer]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (barRef.current && !barRef.current.contains(target)) {
        const submenu = document.querySelector(".model-bar__submenu");
        if (submenu && submenu.contains(target)) return;
        closeMenu();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [closeMenu]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (openMenu && e.key === "Escape") {
        if (acpSubmenuOpen) {
          setAcpSubmenuOpen(false);
          setAcpHoverIndex(-1);
        } else {
          closeMenu();
        }
        e.preventDefault();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openMenu, acpSubmenuOpen, closeMenu]);

  const fetchAcpModels = useCallback(async () => {
    if (acpFetched.current && acpModels.length > 0) return;
    setAcpLoading(true);
    try {
      const res = await fetch("/api/acp/models");
      const data = await res.json();
      if (data.available && Array.isArray(data.models)) {
        setAcpModels(data.models);
        acpFetched.current = true;
      }
    } catch { /* ignore */ }
    setAcpLoading(false);
  }, [acpModels.length]);

  const nonAcpOptions = MODEL_OPTIONS.filter((o) => o.id !== BRIDGE_MODEL_ID);

  const getOptionsCount = () => {
    if (openMenu === "modelo") return nonAcpOptions.length + 1; // +1 for ACP entry
    if (openMenu === "status") return 2;
    if (openMenu === "modulo") return Object.keys(MODULE_LABELS_PT).length;
    return 0;
  };

  const acpItemIndex = 1; // ACP is always the second item (after "Padrão")

  const handleDropdownKey = (e: React.KeyboardEvent, menu: OpenMenu) => {
    if (!openMenu || openMenu !== menu) return;

    if (acpSubmenuOpen && menu === "modelo") {
      const n = acpModels.length + 1; // +1 for "Auto"
      if (e.key === "Escape") {
        setAcpSubmenuOpen(false);
        setAcpHoverIndex(-1);
        e.preventDefault();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setAcpHoverIndex((i) => (i < n - 1 ? i + 1 : 0));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setAcpHoverIndex((i) => (i <= 0 ? n - 1 : i - 1));
        return;
      }
      if (e.key === "Enter" && acpHoverIndex >= 0) {
        e.preventDefault();
        if (acpHoverIndex === 0) {
          handleModelSelect(BRIDGE_MODEL_ID);
        } else {
          const m = acpModels[acpHoverIndex - 1];
          if (m) handleModelSelect(`${ACP_MODEL_PREFIX}${m.id}`);
        }
        return;
      }
      return;
    }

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
      if (menu === "modelo") {
        if (hoverIndex === acpItemIndex) {
          setAcpSubmenuOpen(true);
          setAcpHoverIndex(0);
          fetchAcpModels();
          return;
        }
        const allItems = buildModelItems();
        const item = allItems[hoverIndex];
        if (item) handleModelSelect(item.id);
      }
      if (menu === "status") handleStatusFilter(hoverIndex === 0 ? "all" : "working");
      if (menu === "modulo") {
        const keys = Object.keys(MODULE_LABELS_PT) as ModuleFilter[];
        handleModuleFilter(keys[hoverIndex] ?? "all");
      }
      return;
    }
    if (e.key === "ArrowRight" && menu === "modelo" && hoverIndex === acpItemIndex) {
      e.preventDefault();
      setAcpSubmenuOpen(true);
      setAcpHoverIndex(0);
      fetchAcpModels();
    }
  };

  useEffect(() => {
    setHoverIndex(openMenu ? 0 : -1);
    setAcpSubmenuOpen(false);
    setAcpHoverIndex(-1);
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

  type ModelItem = { id: string; label: string; isAcpGroup?: boolean };

  function buildModelItems(): ModelItem[] {
    const items: ModelItem[] = [];
    items.push({ id: "", label: "Padrão (Auto)" });
    items.push({ id: BRIDGE_MODEL_ID, label: "Cursor ACP", isAcpGroup: true });
    for (const opt of MODEL_OPTIONS) {
      if (opt.id === "" || opt.id === BRIDGE_MODEL_ID) continue;
      items.push({ id: opt.id, label: opt.label });
    }
    return items;
  }

  const modelItems = buildModelItems();
  const currentModelLabel = getDisplayLabel(modelId, acpModels);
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
            {modelItems.map((item, i) => {
              const isActive = item.isAcpGroup
                ? isAcpModel(modelId)
                : modelId === item.id;

              if (item.isAcpGroup) {
                return (
                  <div
                    key="acp-group"
                    ref={acpItemRef}
                    className="model-bar__submenu-wrapper"
                    onMouseEnter={() => {
                      openSubmenu();
                      fetchAcpModels();
                    }}
                    onMouseLeave={scheduleSubmenuClose}
                  >
                    <button
                      role="option"
                      aria-selected={isActive}
                      className={`model-bar__dropdown-item model-bar__dropdown-item--submenu ${isActive ? "model-bar__dropdown-item--active" : ""} ${hoverIndex === i ? "model-bar__dropdown-item--hovered" : ""}`}
                      onClick={(e) => { e.stopPropagation(); handleModelSelect(BRIDGE_MODEL_ID); }}
                      onMouseEnter={() => setHoverIndex(i)}
                    >
                      Cursor ACP
                      <span className="model-bar__submenu-arrow" aria-hidden>▶</span>
                    </button>
                  </div>
                );
              }

              return (
                <button
                  key={item.id || "default"}
                  role="option"
                  aria-selected={isActive}
                  className={`model-bar__dropdown-item ${modelId === item.id ? "model-bar__dropdown-item--active" : ""} ${hoverIndex === i ? "model-bar__dropdown-item--hovered" : ""}`}
                  onClick={(e) => { e.stopPropagation(); handleModelSelect(item.id); }}
                  onMouseEnter={() => setHoverIndex(i)}
                >
                  {item.label}
                </button>
              );
            })}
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

      {acpSubmenuOpen && typeof document !== "undefined" && createPortal(
        <div
          className="model-bar__submenu"
          style={{ top: submenuPos.top, left: submenuPos.left }}
          role="listbox"
          onMouseEnter={cancelCloseTimer}
          onMouseLeave={scheduleSubmenuClose}
        >
          <button
            role="option"
            aria-selected={modelId === BRIDGE_MODEL_ID}
            className={`model-bar__dropdown-item ${modelId === BRIDGE_MODEL_ID ? "model-bar__dropdown-item--active" : ""} ${acpHoverIndex === 0 ? "model-bar__dropdown-item--hovered" : ""}`}
            onClick={(e) => { e.stopPropagation(); handleModelSelect(BRIDGE_MODEL_ID); }}
            onMouseEnter={() => setAcpHoverIndex(0)}
          >
            Auto (padrão IDE)
          </button>
          {acpLoading && acpModels.length === 0 && (
            <div className="model-bar__dropdown-loading">Carregando modelos...</div>
          )}
          {acpModels.map((m, mi) => {
            const acpId = `${ACP_MODEL_PREFIX}${m.id}`;
            return (
              <button
                key={m.id}
                role="option"
                aria-selected={modelId === acpId}
                className={`model-bar__dropdown-item ${modelId === acpId ? "model-bar__dropdown-item--active" : ""} ${acpHoverIndex === mi + 1 ? "model-bar__dropdown-item--hovered" : ""}`}
                onClick={(e) => { e.stopPropagation(); handleModelSelect(acpId); }}
                onMouseEnter={() => setAcpHoverIndex(mi + 1)}
                title={m.description || undefined}
              >
                {m.name}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}
