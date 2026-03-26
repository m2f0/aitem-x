"use client";

import { useState } from "react";
import type { Agent, ChatRoom } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";

interface CreateRoomModalProps {
  agents: Agent[];
  onClose: () => void;
  onCreate: (room: ChatRoom) => void;
}

export function CreateRoomModal({ agents, onClose, onCreate }: CreateRoomModalProps) {
  const [name, setName] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setError("");
  };

  const selectAll = () => {
    setSelectedIds(new Set(agents.map((a) => a.id)));
  };

  const selectNone = () => {
    setSelectedIds(new Set());
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Digite um nome para a sala");
      return;
    }
    if (selectedIds.size < 2) {
      setError("Selecione pelo menos 2 agentes");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, agentIds: Array.from(selectedIds) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao criar sala");
        return;
      }
      onCreate(data.room);
    } catch {
      setError("Erro de conexao");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="create-room-overlay" onClick={onClose}>
      <div className="create-room-modal" onClick={(e) => e.stopPropagation()}>
        <div className="create-room-modal__header">
          <span className="create-room-modal__title">Nova Sala de Conversa</span>
          <button className="create-room-modal__close" onClick={onClose}>✕</button>
        </div>

        <div className="create-room-modal__body">
          <label className="create-room-modal__label">Nome da Sala</label>
          <input
            className="create-room-modal__input"
            type="text"
            placeholder="Ex: Brainstorm Arquitetura"
            value={name}
            onChange={(e) => { setName(e.target.value); setError(""); }}
            autoFocus
            maxLength={64}
          />

          <div className="create-room-modal__agents-header">
            <label className="create-room-modal__label">
              Agentes ({selectedIds.size} selecionados)
            </label>
            <div className="create-room-modal__bulk-actions">
              <button className="create-room-modal__bulk-btn" onClick={selectAll}>Todos</button>
              <button className="create-room-modal__bulk-btn" onClick={selectNone}>Nenhum</button>
            </div>
          </div>

          <div className="create-room-modal__agents-list">
            {agents.map((agent) => {
              const checked = selectedIds.has(agent.id);
              return (
                <button
                  key={agent.id}
                  className={`create-room-modal__agent ${checked ? "create-room-modal__agent--selected" : ""}`}
                  onClick={() => toggle(agent.id)}
                >
                  <span className="create-room-modal__checkbox">
                    {checked ? "☑" : "☐"}
                  </span>
                  <span className="create-room-modal__agent-avatar">
                    <PixelAvatar agentId={agent.id} sizeVar="sidebar" />
                  </span>
                  <span className="create-room-modal__agent-name">{agent.displayName}</span>
                  <span className="create-room-modal__agent-module">{agent.module}</span>
                </button>
              );
            })}
          </div>

          {error && <div className="create-room-modal__error">{error}</div>}
        </div>

        <div className="create-room-modal__footer">
          <button className="create-room-modal__cancel" onClick={onClose}>Cancelar</button>
          <button
            className="create-room-modal__submit"
            onClick={handleCreate}
            disabled={creating}
          >
            {creating ? "Criando..." : "Criar Sala"}
          </button>
        </div>
      </div>
    </div>
  );
}
