"use client";

import { useState, useEffect } from "react";
import type { Agent, BmadModule, ChatRoom } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";
import { CreateRoomModal } from "./CreateRoomModal";

const SIDEBAR_KEY = "aiteam-sidebar-collapsed";

const MODULE_ORDER: BmadModule[] = ["core", "bmm", "bmgd", "bmb"];

const MODULE_LABELS: Record<BmadModule, string> = {
  core: "CORE",
  bmm:  "BMM",
  bmgd: "BMGD",
  bmb:  "BMB",
};

const MODULE_COLORS: Record<BmadModule, string> = {
  core: "#9b59b6",
  bmm:  "#3498db",
  bmgd: "#e67e22",
  bmb:  "#2ecc71",
};

const STATUS_COLORS: Record<string, string> = {
  working:    "#f39c12",
  idle:       "#00c878",
  "in-meeting": "#3498db",
  offline:    "#444",
};

interface SidebarProps {
  agents: Agent[];
  selectedAgentId?: string | null;
  onSelectAgent?: (agent: Agent) => void;
  onAgentContextMenu?: (agent: Agent, e: React.MouseEvent) => void;
  rooms?: ChatRoom[];
  selectedRoomId?: string | null;
  onSelectRoom?: (room: ChatRoom) => void;
  onCreateRoom?: (room: ChatRoom) => void;
  onDeleteRoom?: (roomId: string) => void;
}

interface ModuleSectionProps {
  module: BmadModule;
  agents: Agent[];
  selectedAgentId?: string | null;
  onSelectAgent?: (agent: Agent) => void;
  onAgentContextMenu?: (agent: Agent, e: React.MouseEvent) => void;
}

function ModuleSection({ module, agents, selectedAgentId, onSelectAgent, onAgentContextMenu }: ModuleSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const color = MODULE_COLORS[module];
  const activeCount = agents.filter((a) => a.status !== "offline").length;

  return (
    <div className="sidebar-group">
      <button
        className="sidebar-group__header"
        style={{ borderLeftColor: color }}
        onClick={() => setCollapsed((v) => !v)}
      >
        <span className="sidebar-group__label" style={{ color }}>
          {MODULE_LABELS[module]}
        </span>
        <span className="sidebar-group__count">
          {activeCount}/{agents.length}
        </span>
        <span className="sidebar-group__chevron">{collapsed ? "▶" : "▼"}</span>
      </button>

      {!collapsed && (
        <div className="sidebar-group__list">
          {agents.map((agent) => {
            const offline = agent.status === "offline";
            const selected = agent.id === selectedAgentId;
            const statusColor = STATUS_COLORS[agent.status] ?? "#555";

            return (
              <button
                key={agent.id}
                className={`sidebar-agent ${selected ? "sidebar-agent--selected" : ""}`}
                style={{ opacity: offline ? 0.4 : 1, borderLeftColor: selected ? color : "transparent" }}
                onClick={() => onSelectAgent?.(agent)}
                onContextMenu={(e) => { e.preventDefault(); onAgentContextMenu?.(agent, e); }}
                title={agent.name}
              >
                <span className="sidebar-agent__avatar">
                  <PixelAvatar agentId={agent.id} sizeVar="sidebar" />
                </span>
                <div className="sidebar-agent__info">
                  <span className="sidebar-agent__name">{agent.displayName}</span>
                  <span className="sidebar-agent__status" style={{ color: statusColor }}>
                    ● {agent.status}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

type QuickFilter = "todos" | "salas" | "agentes" | "ativos";

const QUICK_FILTERS: { id: QuickFilter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "salas", label: "Salas" },
  { id: "agentes", label: "Agentes" },
  { id: "ativos", label: "Ativos" },
];

export function Sidebar({
  agents,
  selectedAgentId,
  onSelectAgent,
  onAgentContextMenu,
  rooms = [],
  selectedRoomId,
  onSelectRoom,
  onCreateRoom,
  onDeleteRoom,
}: SidebarProps) {
  const [search, setSearch] = useState("");
  const [collapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(SIDEBAR_KEY) === "true";
  });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("todos");

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, String(collapsed));
  }, [collapsed]);

  const query = search.trim().toLowerCase();

  const showRooms = quickFilter === "todos" || quickFilter === "salas";
  const showAgents = quickFilter !== "salas";
  const onlyActive = quickFilter === "ativos";

  const byModule = MODULE_ORDER.reduce<Record<BmadModule, Agent[]>>(
    (acc, m) => {
      acc[m] = agents.filter((a) => {
        if (a.module !== m) return false;
        if (onlyActive && a.status === "offline") return false;
        if (!query) return true;
        return (
          a.displayName.toLowerCase().includes(query) ||
          a.name.toLowerCase().includes(query) ||
          a.status.toLowerCase().includes(query)
        );
      });
      return acc;
    },
    { core: [], bmm: [], bmgd: [], bmb: [] }
  );

  const totalFiltered = Object.values(byModule).reduce((s, arr) => s + arr.length, 0);

  return (
    <aside className={`sidebar ${collapsed ? "sidebar--collapsed" : ""}`}>
      <button
        className="sidebar__toggle"
        onClick={() => setSidebarCollapsed((v) => !v)}
        title={collapsed ? "Expandir painel" : "Recolher painel"}
      >
        {collapsed ? "▶" : "◀"}
      </button>

      {!collapsed && (
        <>
          <div className="sidebar__header">
            <span className="sidebar__title">AGENTS</span>
            <span className="sidebar__total">{agents.length}</span>
          </div>

          <div className="sidebar__search-wrap">
            <input
              className="sidebar__search"
              type="text"
              placeholder="Filtrar..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button className="sidebar__search-clear" onClick={() => setSearch("")} title="Limpar">
                ✕
              </button>
            )}
          </div>

          <div className="sidebar__quick-filters">
            {QUICK_FILTERS.map((f) => (
              <button
                key={f.id}
                className={`sidebar__filter-chip${quickFilter === f.id ? " sidebar__filter-chip--active" : ""}`}
                onClick={() => setQuickFilter(f.id === quickFilter ? "todos" : f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="sidebar__groups">
            {/* Rooms section */}
            {showRooms && rooms.length > 0 && (
              <div className="sidebar-group">
                <div className="sidebar-group__header sidebar-group__header--rooms">
                  <span className="sidebar-group__label sidebar-group__label--rooms">SALAS</span>
                  <span className="sidebar-group__count">{rooms.length}</span>
                </div>
                <div className="sidebar-group__list">
                  {rooms.map((room) => {
                    const active = room.id === selectedRoomId;
                    const roomAgents = room.agentIds
                      .map((id) => agents.find((a) => a.id === id))
                      .filter(Boolean) as Agent[];
                    const names = roomAgents.map((a) => a.displayName);
                    const tooltipText = `${room.name}\n${names.join(", ")}`;

                    return (
                      <div key={room.id} className={`sidebar-room ${active ? "sidebar-room--selected" : ""}`}>
                        <button
                          className="sidebar-room__btn"
                          onClick={() => onSelectRoom?.(room)}
                          title={tooltipText}
                        >
                          <span className="sidebar-room__icon">💬</span>
                          <div className="sidebar-room__info">
                            <span className="sidebar-room__name">{room.name}</span>
                            <span className="sidebar-room__agents-preview">
                              {names.length <= 3
                                ? names.join(", ")
                                : `${names.slice(0, 3).join(", ")} +${names.length - 3}`}
                            </span>
                          </div>
                        </button>
                        <button
                          className="sidebar-room__delete"
                          onClick={() => onDeleteRoom?.(room.id)}
                          title="Excluir sala"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {showAgents && (
              <>
                {query && totalFiltered === 0 && (
                  <div className="sidebar__empty">Nenhum agente encontrado</div>
                )}
                {MODULE_ORDER.map((m) =>
                  byModule[m].length > 0 ? (
                    <ModuleSection
                      key={m}
                      module={m}
                      agents={byModule[m]}
                      selectedAgentId={selectedAgentId}
                      onSelectAgent={onSelectAgent}
                      onAgentContextMenu={onAgentContextMenu}
                    />
                  ) : null
                )}
              </>
            )}
          </div>

          <button
            className="sidebar__create-room"
            onClick={() => setShowCreateModal(true)}
            title="Criar nova sala de conversa"
          >
            + Nova Sala
          </button>
        </>
      )}

      {showCreateModal && (
        <CreateRoomModal
          agents={agents}
          onClose={() => setShowCreateModal(false)}
          onCreate={(room) => {
            onCreateRoom?.(room);
            setShowCreateModal(false);
          }}
        />
      )}
    </aside>
  );
}
