# Setup Wizard Web — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar a página `/setup` num wizard web guiado de 3 fases com detecção automática, formulário editável, animações pixel-art e Server Action para gravar `aiteam.config.json`.

**Architecture:** Server Component detecta tudo via `setupDiscovery()` e passa snapshot imutável para o client component `SetupWizard`. O wizard gerencia 3 fases (scan animado → revisão → passo a passo opcional) e chama um Server Action para gravar a config. Após salvar, `router.refresh()` dispara o redirect existente em `page.tsx`.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, CSS custom properties (sem Tailwind), VT323 font, Server Actions (`"use server"`), `useTransition` para estados pending.

**Spec:** `docs/superpowers/specs/2026-03-19-setup-wizard-web-design.md`

---

## Mapa de arquivos

| Ação | Arquivo | Responsabilidade |
|------|---------|-----------------|
| Criar | `lib/setup-discovery.ts` | Discovery completo: BMAD + Cursor CLI + config existente + valores resolvidos |
| Criar | `app/actions/setup-save.ts` | Server Action: lê/escreve `aiteam.config.json` diretamente via `fs` |
| Criar | `app/setup/SetupWizard.tsx` | `"use client"` — orquestra 3 fases + animações + chama Server Action |
| Modificar | `app/globals.css` (linha 3834+) | CSS do wizard + animações + `prefers-reduced-motion` |
| Reescrever | `app/setup/page.tsx` | Chama `setupDiscovery()`, passa para `<SetupWizard>`, remove SetupRefreshButton |
| Deletar | `app/setup/SetupRefreshButton.tsx` | Substituído pelo `router.refresh()` interno do wizard |

---

## Task 1: `lib/setup-discovery.ts`

**Files:**
- Create: `lib/setup-discovery.ts`

Wraps `discoverBmad()` com lógica de config existente, narrowing de módulos e resolução de valores com prioridade `existingConfig > bmad discovery > defaults`.

- [ ] **Step 1: Criar `lib/setup-discovery.ts`**

```typescript
import fs from "fs";
import path from "path";
import os from "os";
import type { BmadModule, Location } from "@/lib/types";
import { discoverBmad } from "@/lib/bmad/discovery";

export interface SetupDiscovery {
  bmadFound: boolean;
  bmadRoot: string;
  bmadVersion: string;
  agents: { id: string; module: BmadModule }[];
  agentsByModule: Partial<Record<BmadModule, number>>;
  cursorCliFound: boolean;
  cursorCliPath: string | null;
  configExists: boolean;
  existingConfig: Partial<{
    bmadRoot: string;
    projectName: string;
    user: string;
    language: string;
    locations: Record<string, Location>;
    setupComplete: boolean;
  }> | null;
  resolved: {
    bmadRoot: string;
    projectName: string;
    user: string;
    language: string;
    locations: Record<BmadModule, Location>;
    setupComplete: boolean;
  };
}

const VALID_MODULES: BmadModule[] = ["core", "bmm", "bmgd", "bmb"];

const DEFAULT_LOCATIONS: Record<BmadModule, Location> = {
  core: "conference",
  bmm: "office",
  bmgd: "kitchen",
  bmb: "workspace",
};

export function setupDiscovery(): SetupDiscovery {
  // 1. Lê config existente diretamente (sem loadConfig — evita cache de módulo)
  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  let configExists = false;
  let existingConfig: SetupDiscovery["existingConfig"] = null;
  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    existingConfig = JSON.parse(raw) as SetupDiscovery["existingConfig"];
    configExists = true;
  } catch {
    // sem config ainda
  }

  // 2. Determina bmadRoot e descobre BMAD
  const bmadRoot =
    existingConfig?.bmadRoot ??
    process.env.AITEAM_BMAD_ROOT ??
    "./";
  const discovery = discoverBmad(bmadRoot);

  // 3. Filtra agentes para módulos válidos (narrowing string → BmadModule)
  const agents: { id: string; module: BmadModule }[] = discovery.agents
    .filter((a) => (VALID_MODULES as string[]).includes(a.module))
    .map((a) => ({ id: a.id, module: a.module as BmadModule }));

  // 4. Conta por módulo
  const agentsByModule: Partial<Record<BmadModule, number>> = {};
  for (const agent of agents) {
    agentsByModule[agent.module] = (agentsByModule[agent.module] ?? 0) + 1;
  }

  // 5. Resolve valores finais (existingConfig > bmad discovery > defaults)
  const resolved: SetupDiscovery["resolved"] = {
    bmadRoot,
    projectName:
      existingConfig?.projectName ||
      discovery.projectName ||
      path.basename(process.cwd()),
    user:
      existingConfig?.user ||
      discovery.user ||
      os.userInfo().username ||
      "user",
    language: existingConfig?.language || discovery.language || "pt-br",
    locations: {
      ...DEFAULT_LOCATIONS,
      ...(existingConfig?.locations as Record<BmadModule, Location> | undefined),
    },
    setupComplete: existingConfig?.setupComplete ?? false,
  };

  return {
    bmadFound: discovery.bmadFound,
    bmadRoot,
    bmadVersion: discovery.bmadVersion,
    agents,
    agentsByModule,
    cursorCliFound: discovery.cursorCliFound,
    cursorCliPath: discovery.cursorCliPath || null,
    configExists,
    existingConfig,
    resolved,
  };
}
```

- [ ] **Step 2: Verificar lint**

```bash
npm run lint
```

Esperado: sem erros em `lib/setup-discovery.ts`.

- [ ] **Step 3: Commit**

```bash
git add lib/setup-discovery.ts
git commit -m "feat: add lib/setup-discovery.ts — enhanced discovery with config resolution"
```

---

## Task 2: `app/actions/setup-save.ts`

**Files:**
- Create: `app/actions/setup-save.ts`

Server Action que escreve `aiteam.config.json` diretamente via `fs` (não via `saveConfig()` — ver spec para o motivo) e cria `.memory/_project.md` se não existir.

- [ ] **Step 1: Criar diretório `app/actions/` se não existir**

```bash
mkdir -p app/actions
```

- [ ] **Step 2: Criar `app/actions/setup-save.ts`**

```typescript
"use server";

import fs from "fs";
import path from "path";
import type { BmadModule, Location } from "@/lib/types";

interface SaveSetupInput {
  bmadRoot: string;
  projectName: string;
  user: string;
  language: string;
  locations: Record<BmadModule, Location>;
}

export async function saveSetupConfig(
  data: SaveSetupInput
): Promise<{ ok: boolean; error?: string }> {
  try {
    const configPath = path.resolve(process.cwd(), "aiteam.config.json");

    // Lê config existente para preservar campos extras (ex: setupComplete anterior)
    let existing: Record<string, unknown> = {};
    try {
      existing = JSON.parse(
        fs.readFileSync(configPath, "utf-8")
      ) as Record<string, unknown>;
    } catch {
      // sem config ainda — ok
    }

    const newConfig = {
      ...existing,
      bmadRoot: data.bmadRoot,
      projectName: data.projectName,
      user: data.user,
      language: data.language,
      locations: data.locations,
      setupComplete: true,
    };

    fs.writeFileSync(configPath, JSON.stringify(newConfig, null, 2), "utf-8");

    // Cria .memory/_project.md se não existir
    const memoryDir = path.resolve(process.cwd(), ".memory");
    const projectMemoryPath = path.join(memoryDir, "_project.md");

    if (!fs.existsSync(memoryDir)) {
      fs.mkdirSync(memoryDir, { recursive: true });
    }

    if (!fs.existsSync(projectMemoryPath)) {
      fs.writeFileSync(
        projectMemoryPath,
        `# ${data.projectName}\n\nContexto compartilhado do projeto para todos os agentes.\n`,
        "utf-8"
      );
    }

    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
```

- [ ] **Step 3: Verificar lint**

```bash
npm run lint
```

Esperado: sem erros em `app/actions/setup-save.ts`.

- [ ] **Step 4: Commit**

```bash
git add app/actions/setup-save.ts
git commit -m "feat: add app/actions/setup-save.ts — server action to write aiteam.config.json"
```

---

## Task 3: CSS do wizard em `app/globals.css`

**Files:**
- Modify: `app/globals.css` (append após linha 3833)

Todo o CSS do wizard — animações, fases, formulário, botões, `prefers-reduced-motion`.

- [ ] **Step 1: Adicionar bloco CSS ao final de `app/globals.css`**

Adicionar após a última linha do arquivo (após `.setup-refresh-btn:hover { ... }`):

```css

/* ── Setup Wizard ──────────────────────────────────────────────── */

/* Wrapper para prefers-reduced-motion */
.setup-wizard { position: relative; }

/* Scanline pixel que desce durante o scan */
.wizard-scanline {
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 2px;
  background: linear-gradient(to right, transparent, var(--color-accent-green, #00ff88), transparent);
  animation: wizScanline 1.2s ease-out forwards;
  pointer-events: none;
}
@keyframes wizScanline {
  from { top: 0; opacity: 1; }
  to   { top: 100%; opacity: 0; }
}

/* Label "Escaneando..." */
.wizard-scanning-label {
  font-family: var(--font-pixel, monospace);
  color: var(--color-accent-green, #00ff88);
  font-size: 1rem;
  margin-bottom: 16px;
  letter-spacing: 1px;
}

/* Lista de itens detectados */
.wizard-scan-list {
  list-style: none; padding: 0; margin: 0 0 24px 0;
  display: flex; flex-direction: column; gap: 8px;
}
.wizard-scan-item {
  display: grid;
  grid-template-columns: 20px 110px 1fr;
  gap: 12px;
  font-family: var(--font-pixel, monospace);
  font-size: 0.9rem;
  opacity: 0;
  transform: translateX(-8px);
  animation: wizFadeSlideIn 0.4s ease-out forwards;
}
@keyframes wizFadeSlideIn {
  from { opacity: 0; transform: translateX(-8px); }
  to   { opacity: 1; transform: translateX(0); }
}

/* Ícones de status */
.wizard-scan-icon--ok    { color: var(--color-accent-green, #00ff88); animation: wizCheckPulse 0.35s ease-out; }
.wizard-scan-icon--warn  { color: #ffaa00; }
.wizard-scan-icon--error { color: var(--color-accent-red, #ff4757); }
@keyframes wizCheckPulse {
  0%   { transform: scale(0); }
  60%  { transform: scale(1.3); }
  100% { transform: scale(1); }
}
.wizard-scan-label  { font-weight: bold; text-transform: uppercase; color: var(--color-text, #eaeaea); }
.wizard-scan-detail { color: var(--color-text-muted, #a0a0a0); word-break: break-all; }

/* Transição entre fases: slide da direita */
.wizard-phase--slidein {
  animation: wizPhaseIn 0.3s ease-out;
}
@keyframes wizPhaseIn {
  from { opacity: 0; transform: translateX(24px); }
  to   { opacity: 1; transform: translateX(0); }
}

/* Botão com fade-in (aparece após scan completo) */
.wizard-btn--fadein {
  animation: wizFadeSlideIn 0.4s ease-out;
}

/* Título das fases */
.wizard-phase-title {
  font-family: var(--font-pixel, monospace);
  font-size: 1.2rem;
  color: var(--color-accent-green, #00ff88);
  text-transform: uppercase;
  letter-spacing: 2px;
  margin-bottom: 20px;
}

/* Formulário de revisão */
.wizard-form {
  display: flex; flex-direction: column; gap: 12px; margin-bottom: 20px;
}
.wizard-field {
  display: grid;
  grid-template-columns: 120px 1fr;
  align-items: center;
  gap: 8px 12px;
  font-family: var(--font-pixel, monospace);
  font-size: 0.9rem;
}
.wizard-field-label {
  color: var(--color-text-muted, #a0a0a0);
  text-transform: uppercase;
  font-size: 0.8rem;
  letter-spacing: 1px;
}
.wizard-field-warn {
  grid-column: 2;
  color: #ffaa00;
  font-size: 0.8rem;
  margin-top: 2px;
}

.wizard-input,
.wizard-select {
  background: var(--color-bg-dark, #1a1a2e);
  border: 1px solid var(--color-border-muted, #533483);
  color: var(--color-text, #eaeaea);
  font-family: var(--font-pixel, monospace);
  font-size: 0.9rem;
  padding: 6px 10px;
  width: 100%;
  outline: none;
  appearance: none;
  -webkit-appearance: none;
}
.wizard-input:focus,
.wizard-select:focus {
  border-color: var(--color-accent-green, #00ff88);
}

/* Barra de progresso (passo a passo) */
.wizard-progress {
  height: 8px;
  background: var(--color-bg-panel, #16213e);
  border: 1px solid var(--color-border-muted, #533483);
  margin-bottom: 6px;
  overflow: hidden;
}
.wizard-progress-bar {
  height: 100%;
  background: var(--color-accent-green, #00ff88);
  transition: width 0.3s steps(8);
}
.wizard-progress-label {
  font-family: var(--font-pixel, monospace);
  font-size: 0.8rem;
  color: var(--color-text-muted, #a0a0a0);
  margin-bottom: 20px;
}

/* Pergunta de cada step */
.wizard-step-question {
  font-family: var(--font-pixel, monospace);
  font-size: 1rem;
  color: var(--color-text, #eaeaea);
  margin-bottom: 12px;
}
.wizard-step--slidein {
  animation: wizPhaseIn 0.2s ease-out;
}

/* Ações (botões) */
.wizard-actions {
  display: flex; gap: 12px; margin-top: 20px; flex-wrap: wrap;
}
.wizard-btn {
  font-family: var(--font-pixel, monospace);
  font-size: 1rem;
  padding: 8px 20px;
  cursor: pointer;
  letter-spacing: 1px;
  border: 0;
  transition: background 0.15s, opacity 0.15s;
}
.wizard-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.wizard-btn--primary {
  background: var(--color-accent-green, #00ff88);
  color: #000;
}
.wizard-btn--primary:hover:not(:disabled) { background: #00cc66; }

.wizard-btn--secondary {
  background: transparent;
  border: 1px solid var(--color-border-muted, #533483);
  color: var(--color-text, #eaeaea);
}
.wizard-btn--secondary:hover {
  border-color: var(--color-accent-green, #00ff88);
  color: var(--color-accent-green, #00ff88);
}

/* Botão de sucesso com flash */
.wizard-btn--success {
  background: transparent !important;
  border: 1px solid var(--color-accent-green, #00ff88);
  color: var(--color-accent-green, #00ff88);
  animation: wizBorderFlash 0.5s ease-out;
}
@keyframes wizBorderFlash {
  0%   { box-shadow: 0 0 0 0 rgba(0,255,136,0.6); }
  50%  { box-shadow: 0 0 0 6px rgba(0,255,136,0); }
  100% { box-shadow: 0 0 0 0 rgba(0,255,136,0); }
}

/* Mensagem de erro inline */
.wizard-error {
  color: var(--color-accent-red, #ff4757);
  font-family: var(--font-pixel, monospace);
  font-size: 0.9rem;
  margin-top: 8px;
  padding: 8px;
  border: 1px solid var(--color-accent-red, #ff4757);
}

/* prefers-reduced-motion: desabilita todas animações */
@media (prefers-reduced-motion: reduce) {
  .setup-wizard * {
    animation: none !important;
    transition: none !important;
  }
  .wizard-scan-item {
    opacity: 1;
    transform: none;
  }
}
```

- [ ] **Step 2: Verificar lint**

```bash
npm run lint
```

Esperado: sem erros.

- [ ] **Step 3: Commit**

```bash
git add app/globals.css
git commit -m "feat: add setup wizard CSS with pixel-art animations"
```

---

## Task 4: `app/setup/SetupWizard.tsx`

**Files:**
- Create: `app/setup/SetupWizard.tsx`

Client component com as 3 fases. Contém `ScanPhase`, `ReviewPhase` e `StepsPhase` como funções locais no mesmo arquivo. Usa `useTransition` para o Server Action e `useEffect` para as animações de scan.

- [ ] **Step 1: Criar `app/setup/SetupWizard.tsx`**

```tsx
"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { BmadModule, Location } from "@/lib/types";
import type { SetupDiscovery } from "@/lib/setup-discovery";
import { saveSetupConfig } from "@/app/actions/setup-save";

// ─────────────────────────────────────────────
// Tipos internos
// ─────────────────────────────────────────────

type Phase = "scan" | "review" | "steps";

interface FormData {
  bmadRoot: string;
  projectName: string;
  user: string;
  language: string;
  locations: Record<BmadModule, Location>;
}

const LOCATIONS: Location[] = ["conference", "office", "kitchen", "workspace"];
const ALL_MODULES: BmadModule[] = ["core", "bmm", "bmgd", "bmb"];
const TOTAL_STEPS = 5;

// ─────────────────────────────────────────────
// Componente raiz
// ─────────────────────────────────────────────

export function SetupWizard({ data }: { data: SetupDiscovery }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("scan");
  const [revealed, setRevealed] = useState(false);
  const [btnVisible, setBtnVisible] = useState(false);
  const [form, setForm] = useState<FormData>({
    bmadRoot: data.resolved.bmadRoot,
    projectName: data.resolved.projectName,
    user: data.resolved.user,
    language: data.resolved.language,
    locations: { ...data.resolved.locations },
  });
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  const bmadRootChanged = form.bmadRoot !== data.resolved.bmadRoot;

  // Dispara animação de scan ao montar
  useEffect(() => {
    const t1 = setTimeout(() => setRevealed(true), 100);
    // 6 itens × 0.15s delay + 0.4s animação ≈ 1.3s; botão após 1.5s
    const t2 = setTimeout(() => setBtnVisible(true), 1500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await saveSetupConfig(form);
      if (result.ok) {
        setSuccess(true);
        // Aguarda animação de sucesso antes de refresh
        setTimeout(() => router.refresh(), 800);
      } else {
        setError(result.error ?? "Erro desconhecido");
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
          onNext={() => setPhase("review")}
        />
      )}
      {phase === "review" && (
        <ReviewPhase
          form={form}
          setForm={setForm}
          bmadRootChanged={bmadRootChanged}
          error={error}
          success={success}
          isPending={isPending}
          onSave={handleSave}
          onSteps={() => setPhase("steps")}
        />
      )}
      {phase === "steps" && (
        <StepsPhase
          form={form}
          setForm={setForm}
          step={step}
          setStep={setStep}
          error={error}
          success={success}
          isPending={isPending}
          onSave={handleSave}
          onBack={() => setPhase("review")}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Fase 1 — Scan
// ─────────────────────────────────────────────

type ScanItem = { label: string; status: "ok" | "warn" | "error"; detail: string };

function buildScanItems(data: SetupDiscovery): ScanItem[] {
  const modulesSummary = (Object.entries(data.agentsByModule) as [BmadModule, number][])
    .map(([m, n]) => `${m}(${n})`)
    .join(", ");

  return [
    {
      label: "BMAD",
      status: data.bmadFound ? "ok" : "error",
      detail: data.bmadFound
        ? `v${data.bmadVersion} em ${data.bmadRoot}`
        : `Não encontrado em ${data.bmadRoot}`,
    },
    {
      label: "Agentes",
      status: data.agents.length > 0 ? "ok" : "warn",
      detail:
        data.agents.length > 0
          ? `${data.agents.length} detectados — ${modulesSummary || "nenhum módulo"}`
          : "Nenhum agente encontrado",
    },
    {
      label: "Cursor CLI",
      status: data.cursorCliFound ? "ok" : "warn",
      detail: data.cursorCliFound
        ? (data.cursorCliPath ?? "encontrado")
        : "Não encontrado (comandos não funcionarão)",
    },
    {
      label: "Config",
      status: data.configExists ? "ok" : "warn",
      detail: data.configExists
        ? "aiteam.config.json presente"
        : "Será criado",
    },
    {
      label: "Projeto",
      status: "ok",
      detail: data.resolved.projectName || "(detectado do diretório)",
    },
    {
      label: "Locations",
      status: "ok",
      detail: data.configExists ? "Configuração existente" : "Defaults aplicados",
    },
  ];
}

function ScanPhase({
  data,
  revealed,
  btnVisible,
  onNext,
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
        {revealed &&
          items.map((item, i) => (
            <li
              key={item.label}
              className="wizard-scan-item"
              style={{ animationDelay: `${i * 0.15}s` }}
            >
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
          Revisar configuração ›
        </button>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Fase 2 — Revisão
// ─────────────────────────────────────────────

function ReviewPhase({
  form,
  setForm,
  bmadRootChanged,
  error,
  success,
  isPending,
  onSave,
  onSteps,
}: {
  form: FormData;
  setForm: React.Dispatch<React.SetStateAction<FormData>>;
  bmadRootChanged: boolean;
  error: string | null;
  success: boolean;
  isPending: boolean;
  onSave: () => void;
  onSteps: () => void;
}) {
  return (
    <div className="wizard-phase wizard-phase--review wizard-phase--slidein">
      <h2 className="wizard-phase-title">Revisar configuração</h2>

      <div className="wizard-form">
        <label className="wizard-field">
          <span className="wizard-field-label">bmadRoot</span>
          <input
            className="wizard-input"
            value={form.bmadRoot}
            onChange={(e) => setForm((f) => ({ ...f, bmadRoot: e.target.value }))}
          />
          {bmadRootChanged && (
            <span className="wizard-field-warn">
              ⚠ Alterar bmadRoot pode afetar a contagem de agentes exibida
            </span>
          )}
        </label>

        <label className="wizard-field">
          <span className="wizard-field-label">projectName</span>
          <input
            className="wizard-input"
            value={form.projectName}
            onChange={(e) => setForm((f) => ({ ...f, projectName: e.target.value }))}
          />
        </label>

        <label className="wizard-field">
          <span className="wizard-field-label">user</span>
          <input
            className="wizard-input"
            value={form.user}
            onChange={(e) => setForm((f) => ({ ...f, user: e.target.value }))}
          />
        </label>

        <label className="wizard-field">
          <span className="wizard-field-label">language</span>
          <input
            className="wizard-input"
            value={form.language}
            onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
          />
        </label>

        {ALL_MODULES.map((mod) => (
          <label key={mod} className="wizard-field">
            <span className="wizard-field-label">{mod} →</span>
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
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      {error && <p className="wizard-error">✗ {error}</p>}

      <div className="wizard-actions">
        <button
          className={`wizard-btn wizard-btn--primary ${success ? "wizard-btn--success" : ""}`}
          onClick={onSave}
          disabled={isPending || success}
        >
          {success ? "✓ Salvo!" : isPending ? "Salvando..." : "⚡ Aplicar tudo"}
        </button>
        <button className="wizard-btn wizard-btn--secondary" onClick={onSteps}>
          Passo a passo ›
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Fase 3 — Passo a passo
// ─────────────────────────────────────────────

function StepsPhase({
  form,
  setForm,
  step,
  setStep,
  error,
  success,
  isPending,
  onSave,
  onBack,
}: {
  form: FormData;
  setForm: React.Dispatch<React.SetStateAction<FormData>>;
  step: number;
  setStep: React.Dispatch<React.SetStateAction<number>>;
  error: string | null;
  success: boolean;
  isPending: boolean;
  onSave: () => void;
  onBack: () => void;
}) {
  const isLast = step === TOTAL_STEPS - 1;

  return (
    <div className="wizard-phase wizard-phase--steps wizard-phase--slidein">
      <div className="wizard-progress">
        <div
          className="wizard-progress-bar"
          style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }}
        />
      </div>
      <p className="wizard-progress-label">
        {step + 1} de {TOTAL_STEPS}
      </p>

      <div className="wizard-step wizard-step--slidein" key={step}>
        {step === 0 && (
          <>
            <p className="wizard-step-question">Onde está o BMAD instalado? (bmadRoot)</p>
            <input
              className="wizard-input"
              value={form.bmadRoot}
              onChange={(e) => setForm((f) => ({ ...f, bmadRoot: e.target.value }))}
            />
          </>
        )}

        {step === 1 && (
          <>
            <p className="wizard-step-question">Identificação do projeto</p>
            <div className="wizard-form">
              <label className="wizard-field">
                <span className="wizard-field-label">projectName</span>
                <input
                  className="wizard-input"
                  value={form.projectName}
                  onChange={(e) => setForm((f) => ({ ...f, projectName: e.target.value }))}
                />
              </label>
              <label className="wizard-field">
                <span className="wizard-field-label">user</span>
                <input
                  className="wizard-input"
                  value={form.user}
                  onChange={(e) => setForm((f) => ({ ...f, user: e.target.value }))}
                />
              </label>
              <label className="wizard-field">
                <span className="wizard-field-label">language</span>
                <input
                  className="wizard-input"
                  value={form.language}
                  onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
                />
              </label>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <p className="wizard-step-question">Onde ficam os agentes CORE?</p>
            <select
              className="wizard-select"
              value={form.locations.core}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  locations: { ...f.locations, core: e.target.value as Location },
                }))
              }
            >
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </>
        )}

        {step === 3 && (
          <>
            <p className="wizard-step-question">Onde ficam os agentes BMM?</p>
            <select
              className="wizard-select"
              value={form.locations.bmm}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  locations: { ...f.locations, bmm: e.target.value as Location },
                }))
              }
            >
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </>
        )}

        {step === 4 && (
          <>
            <p className="wizard-step-question">Locations dos módulos restantes</p>
            <div className="wizard-form">
              <label className="wizard-field">
                <span className="wizard-field-label">bmgd →</span>
                <select
                  className="wizard-select"
                  value={form.locations.bmgd}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      locations: { ...f.locations, bmgd: e.target.value as Location },
                    }))
                  }
                >
                  {LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </label>
              <label className="wizard-field">
                <span className="wizard-field-label">bmb →</span>
                <select
                  className="wizard-select"
                  value={form.locations.bmb}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      locations: { ...f.locations, bmb: e.target.value as Location },
                    }))
                  }
                >
                  {LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}
      </div>

      {error && <p className="wizard-error">✗ {error}</p>}

      <div className="wizard-actions">
        <button
          className="wizard-btn wizard-btn--secondary"
          onClick={() => (step === 0 ? onBack() : setStep((s) => s - 1))}
        >
          ‹ Voltar
        </button>
        {isLast ? (
          <button
            className={`wizard-btn wizard-btn--primary ${success ? "wizard-btn--success" : ""}`}
            onClick={onSave}
            disabled={isPending || success}
          >
            {success ? "✓ Salvo!" : isPending ? "Salvando..." : "Salvar"}
          </button>
        ) : (
          <button
            className="wizard-btn wizard-btn--primary"
            onClick={() => setStep((s) => s + 1)}
          >
            Próximo ›
          </button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verificar lint**

```bash
npm run lint
```

Esperado: sem erros em `app/setup/SetupWizard.tsx`.

- [ ] **Step 3: Commit**

```bash
git add app/setup/SetupWizard.tsx
git commit -m "feat: add SetupWizard client component with 3-phase wizard and animations"
```

---

## Task 5: Reescrever `app/setup/page.tsx` e remover `SetupRefreshButton.tsx`

**Files:**
- Rewrite: `app/setup/page.tsx`
- Delete: `app/setup/SetupRefreshButton.tsx`

O `page.tsx` mantém o guard `checkHealth()` para o redirect, chama `setupDiscovery()` para passar dados ao wizard, e não importa mais `SetupRefreshButton`.

- [ ] **Step 1: Reescrever `app/setup/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { checkHealth } from "@/lib/health";
import { setupDiscovery } from "@/lib/setup-discovery";
import { SetupWizard } from "./SetupWizard";

export default async function SetupPage() {
  const health = await checkHealth();

  if (health.setupComplete) {
    redirect("/");
  }

  const discovery = setupDiscovery();

  return (
    <div className="setup-page">
      <h1 className="setup-title">4AITEAM-X — Setup</h1>
      <SetupWizard data={discovery} />
    </div>
  );
}
```

- [ ] **Step 2: Deletar `app/setup/SetupRefreshButton.tsx`**

```bash
rm app/setup/SetupRefreshButton.tsx
```

- [ ] **Step 3: Verificar build completo**

```bash
npm run build
```

Esperado: sem erros de compilação. TypeScript deve passar, todos os imports resolvidos.

- [ ] **Step 4: Verificar lint**

```bash
npm run lint
```

Esperado: sem erros.

- [ ] **Step 5: Testar manualmente**

1. Acesse `http://localhost:3000/setup`
2. Verificar: scanline pixel desce, itens aparecem um a um com delay
3. Verificar: após ~1.5s botão "Revisar configuração ›" aparece com fade
4. Clicar → formulário slide-in da direita, valores pré-preenchidos
5. Clicar "⚡ Aplicar tudo" → botão mostra "Salvando..." → "✓ Salvo!" → redirect para `/`
6. Verificar que `aiteam.config.json` foi gravado com `setupComplete: true`
7. Voltar a `/setup` — deve redirecionar para `/` imediatamente
8. Testar "Passo a passo ›" — barra de progresso avança, slides entre steps
9. No último step, clicar "Salvar" → mesmo fluxo de sucesso

- [ ] **Step 6: Commit final**

```bash
git add app/setup/page.tsx
git rm app/setup/SetupRefreshButton.tsx
git commit -m "feat: rewrite setup page with web wizard, remove SetupRefreshButton"
```

---

## Verificação pós-implementação

Após todos os tasks:

```bash
npm run build && npm run lint
```

Ambos devem passar sem erros. O CLI `npm run setup` deve continuar funcionando independentemente (não foi tocado).
