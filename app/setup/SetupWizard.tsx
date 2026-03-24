"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { BmadModule, Location } from "@/lib/types";
import type { SetupDiscovery } from "@/lib/setup-discovery";
import { saveSetupConfig } from "@/app/actions/setup-save";

type Phase = "scan" | "configure" | "saving" | "done";

interface FormData {
  bmadRoot: string;
  projectName: string;
  user: string;
  language: string;
  locations: Record<BmadModule, Location>;
  agentNames: Record<string, string>;
}

const LOCATIONS: Location[] = ["conference", "office", "kitchen", "workspace"];
const LOCATION_LABELS: Record<Location, string> = {
  conference: "🏛 Sala de Conferência",
  office: "🖥 Escritório",
  kitchen: "☕ Cozinha",
  workspace: "🔧 Workspace",
};

const MODULE_LABELS: Record<BmadModule, string> = {
  core: "Core (Orquestrador)",
  bmm: "BMM (Dev Team)",
  bmgd: "BMGD (Game Dev)",
  bmb: "BMB (Builder)",
};

type ScanItem = { label: string; status: "ok" | "warn" | "error"; detail: string };

function buildScanItems(data: SetupDiscovery): ScanItem[] {
  const modulesSummary = (Object.entries(data.agentsByModule) as [BmadModule, number][])
    .map(([m, n]) => `${m}(${n})`)
    .join(", ");

  return [
    {
      label: "BMAD Framework",
      status: data.bmadFound ? "ok" : "error",
      detail: data.bmadFound
        ? `v${data.bmadVersion} — ${data.bmadRoot}`
        : `Não encontrado em ${data.bmadRoot}`,
    },
    {
      label: "Agentes",
      status: data.agents.length > 0 ? "ok" : "warn",
      detail: data.agents.length > 0
        ? `${data.agents.length} detectados — ${modulesSummary}`
        : "Nenhum agente encontrado",
    },
    {
      label: "Cursor Agent CLI",
      status: data.cursorCliFound ? "ok" : "warn",
      detail: data.cursorCliFound
        ? "Instalado e pronto"
        : "Não encontrado — instale o Cursor IDE",
    },
    {
      label: "Configuração",
      status: data.configExists ? "ok" : "warn",
      detail: data.configExists ? "aiteam.config.json presente" : "Será criado agora",
    },
  ];
}

function buildInitialAgentNames(agents: SetupDiscovery["agents"]): Record<string, string> {
  const names: Record<string, string> = {};
  for (const a of agents) {
    names[a.id] = a.displayName;
  }
  return names;
}

// ── Root Component ─────────────────────────────────────────

export function SetupWizard({ data }: { data: SetupDiscovery }) {
  const router = useRouter();
  const isExisting = data.configExists;
  const [phase, setPhase] = useState<Phase>(isExisting ? "configure" : "scan");
  const [revealed, setRevealed] = useState(false);
  const [btnVisible, setBtnVisible] = useState(false);
  const [form, setForm] = useState<FormData>({
    bmadRoot: data.resolved.bmadRoot,
    projectName: data.resolved.projectName,
    user: data.resolved.user,
    language: data.resolved.language,
    locations: { ...data.resolved.locations },
    agentNames: buildInitialAgentNames(data.agents),
  });
  const [error, setError] = useState<string | null>(null);
  const [saveResult, setSaveResult] = useState<{ agentsCreated?: number } | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const t1 = setTimeout(() => setRevealed(true), 100);
    const t2 = setTimeout(() => setBtnVisible(true), 1500);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  function handleSave() {
    setError(null);
    setPhase("saving");
    startTransition(async () => {
      const result = await saveSetupConfig(form);
      if (result.ok) {
        setSaveResult({ agentsCreated: result.agentsCreated });
        setPhase("done");
      } else {
        setError(result.error ?? "Erro desconhecido");
        setPhase("configure");
      }
    });
  }

  return (
    <div className="setup-wizard">
      {phase === "scan" && (
        <ScanPhase
          data={data}
          revealed={revealed}
          btnVisible={btnVisible}
          onNext={() => setPhase("configure")}
        />
      )}
      {phase === "configure" && (
        <ConfigurePhase
          data={data}
          form={form}
          setForm={setForm}
          error={error}
          isPending={isPending}
          isExisting={isExisting}
          onSave={handleSave}
          onBack={isExisting ? () => router.push("/") : () => setPhase("scan")}
        />
      )}
      {phase === "saving" && <SavingPhase />}
      {phase === "done" && (
        <DonePhase
          form={form}
          data={data}
          agentsCreated={saveResult?.agentsCreated ?? 0}
          onDashboard={() => router.push("/")}
        />
      )}
    </div>
  );
}

// ── Phase 1: Scan ──────────────────────────────────────────

function ScanPhase({
  data, revealed, btnVisible, onNext,
}: {
  data: SetupDiscovery;
  revealed: boolean;
  btnVisible: boolean;
  onNext: () => void;
}) {
  const items = buildScanItems(data);

  return (
    <div className="wizard-phase wizard-phase--scan">
      <div className="wizard-scanline" />
      <p className="wizard-scanning-label">⟳ Escaneando projeto...</p>
      <ul className="wizard-scan-list">
        {revealed && items.map((item, i) => (
          <li key={item.label} className="wizard-scan-item" style={{ animationDelay: `${i * 0.15}s` }}>
            <span className={`wizard-scan-icon wizard-scan-icon--${item.status}`}>
              {item.status === "ok" ? "✓" : item.status === "warn" ? "⚠" : "✗"}
            </span>
            <span className="wizard-scan-label">{item.label}</span>
            <span className="wizard-scan-detail">{item.detail}</span>
          </li>
        ))}
      </ul>
      {btnVisible && (
        <button className="wizard-btn wizard-btn--primary wizard-btn--fadein" onClick={onNext}>
          Configurar ›
        </button>
      )}
    </div>
  );
}

// ── Phase 2: Configure ─────────────────────────────────────

function ConfigurePhase({
  data, form, setForm, error, isPending, isExisting, onSave, onBack,
}: {
  data: SetupDiscovery;
  form: FormData;
  setForm: React.Dispatch<React.SetStateAction<FormData>>;
  error: string | null;
  isPending: boolean;
  isExisting: boolean;
  onSave: () => void;
  onBack: () => void;
}) {
  const modules = data.agents.length > 0
    ? [...new Set(data.agents.map((a) => a.module))] as BmadModule[]
    : (["core", "bmm", "bmgd", "bmb"] as BmadModule[]);

  return (
    <div className="wizard-phase wizard-phase--review wizard-phase--slidein">
      <h2 className="wizard-phase-title">
        {isExisting ? "Configurações" : "Configuração do Projeto"}
      </h2>

      {/* Section: BMAD Root */}
      <fieldset className="wizard-section">
        <legend className="wizard-section-title">📁 Localização do BMAD</legend>
        <label className="wizard-field">
          <span className="wizard-field-label">Caminho raiz do BMAD</span>
          <input
            className="wizard-input"
            value={form.bmadRoot}
            onChange={(e) => setForm((f) => ({ ...f, bmadRoot: e.target.value }))}
            placeholder="./"
          />
          <span className="wizard-field-hint">
            Diretório que contém a pasta bmad/ com os agentes
          </span>
        </label>
      </fieldset>

      {/* Section: Project Info */}
      <fieldset className="wizard-section">
        <legend className="wizard-section-title">📋 Informações do Projeto</legend>
        <label className="wizard-field">
          <span className="wizard-field-label">Nome do Projeto</span>
          <input
            className="wizard-input"
            value={form.projectName}
            onChange={(e) => setForm((f) => ({ ...f, projectName: e.target.value }))}
            placeholder="Meu Projeto"
          />
        </label>
        <label className="wizard-field">
          <span className="wizard-field-label">Seu Nome</span>
          <input
            className="wizard-input"
            value={form.user}
            onChange={(e) => setForm((f) => ({ ...f, user: e.target.value }))}
            placeholder="User"
          />
          <span className="wizard-field-hint">
            Os agentes usarão este nome para se comunicar com você
          </span>
        </label>
        <label className="wizard-field">
          <span className="wizard-field-label">Idioma de Comunicação</span>
          <input
            className="wizard-input"
            value={form.language}
            onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
            placeholder="pt-br"
          />
        </label>
      </fieldset>

      {/* Section: Agent Names */}
      {data.agents.length > 0 && (
        <fieldset className="wizard-section">
          <legend className="wizard-section-title">🤖 Nomes dos Agentes</legend>
          <p className="wizard-section-desc">
            Personalize o nome de exibição de cada agente. O ID interno não será alterado.
          </p>
          <div className="wizard-agents-grid">
            {data.agents.map((agent) => (
              <label key={agent.id} className="wizard-field wizard-field--inline">
                <span className="wizard-field-label wizard-field-label--agent">
                  <code className="wizard-agent-id">{agent.id}</code>
                  <span className="wizard-agent-module">{agent.module}</span>
                </span>
                <input
                  className="wizard-input wizard-input--agent"
                  value={form.agentNames[agent.id] ?? agent.displayName}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      agentNames: { ...f.agentNames, [agent.id]: e.target.value },
                    }))
                  }
                  placeholder={agent.displayName}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {/* Section: Module Locations */}
      <fieldset className="wizard-section">
        <legend className="wizard-section-title">🗺 Localização dos Módulos</legend>
        <p className="wizard-section-desc">
          Defina em qual sala do escritório virtual cada módulo de agentes será exibido.
        </p>
        {modules.map((mod) => {
          const count = data.agentsByModule[mod] ?? 0;
          return (
            <label key={mod} className="wizard-field wizard-field--inline">
              <span className="wizard-field-label">
                {MODULE_LABELS[mod] || mod}
                {count > 0 && <span className="wizard-field-count">{count} agentes</span>}
              </span>
              <select
                className="wizard-select"
                value={form.locations[mod]}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    locations: { ...f.locations, [mod]: e.target.value as Location },
                  }))
                }
              >
                {LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>{LOCATION_LABELS[loc]}</option>
                ))}
              </select>
            </label>
          );
        })}
      </fieldset>

      {error && <p className="wizard-error">✗ {error}</p>}

      <div className="wizard-actions">
        <button className="wizard-btn wizard-btn--secondary" onClick={onBack}>
          {isExisting ? "‹ Dashboard" : "‹ Voltar"}
        </button>
        <button
          className="wizard-btn wizard-btn--primary"
          onClick={onSave}
          disabled={isPending || !form.projectName.trim() || !form.user.trim()}
        >
          {isExisting ? "💾 Salvar Configurações" : "⚡ Instalar e Configurar"}
        </button>
      </div>
    </div>
  );
}

// ── Phase 3: Saving ────────────────────────────────────────

function SavingPhase() {
  const [dots, setDots] = useState("");

  useEffect(() => {
    const t = setInterval(() => setDots((d) => d.length >= 3 ? "" : d + "."), 400);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="wizard-phase wizard-phase--saving">
      <div className="wizard-saving-spinner" />
      <p className="wizard-saving-label">Salvando configurações{dots}</p>
    </div>
  );
}

// ── Phase 4: Done ──────────────────────────────────────────

function DonePhase({
  form, data, agentsCreated, onDashboard,
}: {
  form: FormData;
  data: SetupDiscovery;
  agentsCreated: number;
  onDashboard: () => void;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => { setTimeout(() => setVisible(true), 100); }, []);

  const renamedCount = Object.entries(form.agentNames).filter(
    ([id, name]) => {
      const original = data.agents.find((a) => a.id === id);
      return original && original.displayName !== name;
    }
  ).length;

  return (
    <div className={`wizard-phase wizard-phase--done ${visible ? "wizard-phase--visible" : ""}`}>
      <div className="wizard-done-icon">✓</div>
      <h2 className="wizard-done-title">Configurações Salvas!</h2>

      <div className="wizard-done-summary">
        <div className="wizard-done-row">
          <span className="wizard-done-label">Projeto</span>
          <span className="wizard-done-value">{form.projectName}</span>
        </div>
        <div className="wizard-done-row">
          <span className="wizard-done-label">Usuário</span>
          <span className="wizard-done-value">{form.user}</span>
        </div>
        <div className="wizard-done-row">
          <span className="wizard-done-label">Idioma</span>
          <span className="wizard-done-value">{form.language}</span>
        </div>
        <div className="wizard-done-row">
          <span className="wizard-done-label">Agentes</span>
          <span className="wizard-done-value">{data.agents.length} detectados</span>
        </div>
        {renamedCount > 0 && (
          <div className="wizard-done-row">
            <span className="wizard-done-label">Renomeados</span>
            <span className="wizard-done-value">{renamedCount} agente{renamedCount > 1 ? "s" : ""}</span>
          </div>
        )}
        {agentsCreated > 0 && (
          <div className="wizard-done-row">
            <span className="wizard-done-label">Memória</span>
            <span className="wizard-done-value">{agentsCreated} arquivos criados</span>
          </div>
        )}
        <div className="wizard-done-row">
          <span className="wizard-done-label">Cursor CLI</span>
          <span className="wizard-done-value">
            {data.cursorCliFound ? "✓ Instalado" : "⚠ Não encontrado"}
          </span>
        </div>
      </div>

      <div className="wizard-actions">
        <button className="wizard-btn wizard-btn--primary wizard-btn--large" onClick={onDashboard}>
          → Acessar Dashboard
        </button>
      </div>

      {!data.cursorCliFound && (
        <p className="wizard-done-note">
          ⚠ Instale o <a href="https://cursor.com" target="_blank" rel="noopener">Cursor IDE</a> e
          abra o projeto ao menos uma vez para que os agentes possam funcionar.
        </p>
      )}
    </div>
  );
}
