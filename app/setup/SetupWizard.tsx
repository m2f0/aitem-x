"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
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
        // Aguarda animação de sucesso antes de navegar
        setTimeout(() => router.push("/"), 800);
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

      {success ? (
        <div className="wizard-actions">
          <p className="wizard-success-msg">✓ Configuração salva!</p>
          <Link href="/" className="wizard-btn wizard-btn--primary wizard-btn--fadein">
            → Acessar AITeam
          </Link>
        </div>
      ) : (
        <div className="wizard-actions">
          <button
            className="wizard-btn wizard-btn--primary"
            onClick={onSave}
            disabled={isPending}
          >
            {isPending ? "Salvando..." : "⚡ Aplicar tudo"}
          </button>
          <button className="wizard-btn wizard-btn--secondary" onClick={onSteps}>
            Passo a passo ›
          </button>
        </div>
      )}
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

      {success ? (
        <div className="wizard-actions">
          <p className="wizard-success-msg">✓ Configuração salva!</p>
          <Link href="/" className="wizard-btn wizard-btn--primary wizard-btn--fadein">
            → Acessar AITeam
          </Link>
        </div>
      ) : (
        <div className="wizard-actions">
          <button
            className="wizard-btn wizard-btn--secondary"
            onClick={() => (step === 0 ? onBack() : setStep((s) => s - 1))}
          >
            ‹ Voltar
          </button>
          {isLast ? (
            <button
              className="wizard-btn wizard-btn--primary"
              onClick={onSave}
              disabled={isPending}
            >
              {isPending ? "Salvando..." : "Salvar"}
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
      )}
    </div>
  );
}
