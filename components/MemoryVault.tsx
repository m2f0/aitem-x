// components/MemoryVault.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import type { VaultEntry, VaultCategory, SearchResult } from "@/lib/memory/types";
import { useAgentsContext } from "./AgentsProvider";

// VAULT_CATEGORIES duplicado aqui (não importar de lib/memory/ em client components —
// lib/memory/types.ts pode futuramente receber imports de Node.js)
const VAULT_CATEGORIES: VaultCategory[] = [
  "decisions", "lessons", "tasks", "projects", "handoffs",
];

interface MemoryVaultProps {
  open: boolean;
  onClose: () => void;
}

export function MemoryVault({ open, onClose }: MemoryVaultProps) {
  const agents = useAgentsContext();
  const [selectedAgent, setSelectedAgent] = useState<string | null>(agents[0]?.id ?? null);
  const [selectedCategory, setSelectedCategory] = useState<VaultCategory>("decisions");
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [counts, setCounts] = useState<Record<VaultCategory, number>>({
    decisions: 0, lessons: 0, tasks: 0, projects: 0, handoffs: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newTags, setNewTags] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [loading, setLoading] = useState(false);

  // Sync selectedAgent when agents list loads
  useEffect(() => {
    if (!selectedAgent && agents.length > 0) {
      setSelectedAgent(agents[0].id);
    }
  }, [agents, selectedAgent]);

  // Carregar entradas e contagens
  const loadEntries = useCallback(async () => {
    if (!selectedAgent) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/memory/vault?agentId=${selectedAgent}&category=${selectedCategory}`);
      const data = await res.json();
      setEntries(data.entries ?? []);

      // Carregar contagens para todas as categorias
      const countsData: Record<VaultCategory, number> = {
        decisions: 0, lessons: 0, tasks: 0, projects: 0, handoffs: 0,
      };
      await Promise.all(
        VAULT_CATEGORIES.map(async (cat) => {
          const r = await fetch(`/api/memory/vault?agentId=${selectedAgent}&category=${cat}`);
          const d = await r.json();
          countsData[cat] = (d.entries ?? []).length;
        })
      );
      setCounts(countsData);
    } catch { /* ignore */ }
    setLoading(false);
  }, [selectedAgent, selectedCategory]);

  useEffect(() => {
    if (open) {
      loadEntries();
    }
  }, [loadEntries, open]);

  // Busca BM25
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const t = setTimeout(async () => {
      const params = new URLSearchParams({ q: searchQuery, limit: "15" });
      const res = await fetch(`/api/memory/search?${params}`);
      const data = await res.json();
      setSearchResults(data.results ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const handleDelete = async (id: string) => {
    if (!selectedAgent) return;
    await fetch("/api/memory/vault", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: selectedAgent, category: selectedCategory, id }),
    });
    loadEntries();
  };

  const handleSaveEdit = async (id: string) => {
    if (!selectedAgent) return;
    await fetch("/api/memory/vault", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: selectedAgent, category: selectedCategory, id, content: editContent }),
    });
    setEditingId(null);
    loadEntries();
  };

  const handleNewEntry = async () => {
    if (!selectedAgent || !newContent.trim()) return;
    const tags = newTags.split(",").map((t) => t.trim()).filter(Boolean);
    await fetch("/api/memory/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: selectedAgent, category: selectedCategory, content: newContent, tags }),
    });
    setNewContent("");
    setNewTags("");
    setShowNewForm(false);
    loadEntries();
  };

  const displayedEntries = searchResults
    ? searchResults.map((r) => r.entry)
    : entries;

  if (!open) return null;

  return (
    <div className="memory-vault-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="memory-vault-modal">
        {/* Header */}
        <div className="memory-vault-header">
          <span className="memory-vault-title">🧠 MEMORY VAULT</span>
          <input
            className="memory-vault-search"
            placeholder="busca BM25..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button className="memory-vault-close" onClick={onClose}>✕</button>
        </div>

        <div className="memory-vault-body">
          {/* Sidebar: agentes + categorias */}
          <div className="memory-vault-sidebar">
            <div className="memory-vault-section-label">AGENTS</div>
            {agents.map((a) => (
              <button
                key={a.id}
                className={`memory-vault-agent-btn ${selectedAgent === a.id ? "active" : ""}`}
                onClick={() => { setSelectedAgent(a.id); setSearchQuery(""); setSearchResults(null); }}
              >
                {a.displayName}
              </button>
            ))}
            <div className="memory-vault-section-label" style={{ marginTop: "1rem" }}>CATEGORIES</div>
            {VAULT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                className={`memory-vault-cat-btn ${selectedCategory === cat ? "active" : ""}`}
                onClick={() => { setSelectedCategory(cat); setSearchQuery(""); setSearchResults(null); }}
              >
                {cat} <span className="memory-vault-count">{counts[cat]}</span>
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="memory-vault-content">
            {!searchResults && (
              <div className="memory-vault-breadcrumb">
                {selectedAgent?.toUpperCase()} &gt; {selectedCategory}
              </div>
            )}
            {searchResults && (
              <div className="memory-vault-breadcrumb">
                Resultados para &quot;{searchQuery}&quot; ({searchResults.length})
              </div>
            )}

            {!showNewForm && !searchResults && (
              <button className="memory-vault-new-btn" onClick={() => setShowNewForm(true)}>
                + Nova entrada
              </button>
            )}

            {showNewForm && (
              <div className="memory-vault-new-form">
                <textarea
                  className="memory-vault-textarea"
                  placeholder="Conteúdo da entrada..."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={4}
                />
                <input
                  className="memory-vault-tags-input"
                  placeholder="tags (vírgula separadas)"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                />
                <div className="memory-vault-form-actions">
                  <button className="memory-vault-save-btn" onClick={handleNewEntry}>Salvar</button>
                  <button className="memory-vault-cancel-btn" onClick={() => setShowNewForm(false)}>Cancelar</button>
                </div>
              </div>
            )}

            {loading && <div className="memory-vault-loading">Carregando...</div>}

            {displayedEntries.map((entry) => (
              <div key={entry.id} className="memory-vault-entry">
                <div className="memory-vault-entry-meta">
                  <span className="memory-vault-entry-date">{entry.date}</span>
                  {entry.tags.map((t) => (
                    <span key={t} className="memory-vault-tag">#{t}</span>
                  ))}
                  {searchResults && (
                    <span className="memory-vault-entry-origin">
                      {entry.agentId} · {entry.category}
                    </span>
                  )}
                </div>
                {editingId === entry.id ? (
                  <div>
                    <textarea
                      className="memory-vault-textarea"
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      rows={4}
                    />
                    <div className="memory-vault-form-actions">
                      <button className="memory-vault-save-btn" onClick={() => handleSaveEdit(entry.id)}>Salvar</button>
                      <button className="memory-vault-cancel-btn" onClick={() => setEditingId(null)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="memory-vault-entry-content">{entry.content}</div>
                    <div className="memory-vault-entry-actions">
                      <button onClick={() => { setEditingId(entry.id); setEditContent(entry.content); }}>editar</button>
                      <button onClick={() => handleDelete(entry.id)}>deletar</button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {displayedEntries.length === 0 && !loading && (
              <div className="memory-vault-empty">Nenhuma entrada encontrada.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
