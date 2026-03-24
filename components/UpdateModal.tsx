"use client";

import { useState, useRef, useCallback, useEffect } from "react";

type Step = "idle" | "downloading" | "merging" | "installing" | "done" | "restarting" | "error";

interface Props {
  currentVersion: string;
  latestVersion: string;
  onClose: () => void;
}

const STEP_LABELS: Record<string, string> = {
  downloading: "Baixando template",
  merging: "Mesclando arquivos",
  installing: "Instalando dependencias",
  done: "Concluido",
  restarting: "Reiniciando servidor",
};

const STEPS_ORDER: Step[] = ["downloading", "merging", "installing", "done"];

export function UpdateModal({ currentVersion, latestVersion, onClose }: Props) {
  const [step, setStep] = useState<Step>("idle");
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const addLog = useCallback((msg: string) => {
    setLogs((prev) => [...prev, msg]);
  }, []);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  const startUpdate = useCallback(async () => {
    setStep("downloading");
    setLogs([]);
    setError(null);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const res = await fetch("/api/version/update", {
        method: "POST",
        signal: ctrl.signal,
      });

      if (!res.ok || !res.body) {
        setError("Falha ao iniciar atualização.");
        setStep("error");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.step === "error") {
              setError(data.message);
              setStep("error");
              addLog(`ERRO: ${data.message}`);
              return;
            }
            if (data.step) {
              setStep(data.step as Step);
            }
            if (data.message) {
              addLog(data.message);
            }
          } catch {
            // ignore malformed SSE
          }
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError(String(e));
      setStep("error");
    }
  }, [addLog]);

  useEffect(() => {
    if (step !== "done") return;

    let cancelled = false;
    const doRestart = async () => {
      setStep("restarting");
      addLog("Enviando sinal de reinicio...");

      try {
        await fetch("/api/version/restart", { method: "POST" });
      } catch {
        // expected — server may die before responding
      }

      addLog("Aguardando servidor voltar...");

      const poll = async () => {
        for (let i = 0; i < 60; i++) {
          if (cancelled) return;
          await new Promise((r) => setTimeout(r, 2000));
          try {
            const res = await fetch("/api/version/check", {
              cache: "no-store",
            });
            if (res.ok) {
              addLog("Servidor online! Recarregando...");
              await new Promise((r) => setTimeout(r, 500));
              window.location.reload();
              return;
            }
          } catch {
            // still restarting
          }
        }
        setError("Timeout — o servidor nao voltou em 2 minutos.");
        setStep("error");
      };

      poll();
    };

    doRestart();
    return () => {
      cancelled = true;
    };
  }, [step, addLog]);

  const canClose = step === "idle" || step === "error";
  const updating = !canClose;

  const currentStepIdx = STEPS_ORDER.indexOf(step as Step);

  return (
    <div className="update-modal__overlay" onClick={canClose ? onClose : undefined}>
      <div className="update-modal" onClick={(e) => e.stopPropagation()}>
        <div className="update-modal__header">
          <span className="update-modal__title">Atualização do AITeam-X</span>
          {canClose && (
            <button className="update-modal__close" onClick={onClose}>
              ✕
            </button>
          )}
        </div>

        {step === "idle" && (
          <div className="update-modal__body">
            <div className="update-modal__versions">
              <div className="update-modal__version-row">
                <span className="update-modal__label">Versao atual</span>
                <span className="update-modal__value">v{currentVersion}</span>
              </div>
              <div className="update-modal__arrow">→</div>
              <div className="update-modal__version-row">
                <span className="update-modal__label">Nova versao</span>
                <span className="update-modal__value update-modal__value--new">
                  v{latestVersion}
                </span>
              </div>
            </div>
            <a
              className="update-modal__release-link"
              href="https://github.com/INOSX/AITeam/releases"
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver release notes
            </a>
            <div className="update-modal__actions">
              <button className="update-modal__btn update-modal__btn--primary" onClick={startUpdate}>
                Atualizar Agora
              </button>
              <button className="update-modal__btn update-modal__btn--secondary" onClick={onClose}>
                Depois
              </button>
            </div>
          </div>
        )}

        {updating && (
          <div className="update-modal__body">
            <div className="update-modal__progress">
              {STEPS_ORDER.map((s, i) => {
                const isActive = s === step || (step === "restarting" && s === "done");
                const isDone = i < currentStepIdx || step === "restarting" || step === "done";
                return (
                  <div
                    key={s}
                    className={`update-modal__step ${isDone ? "update-modal__step--done" : ""} ${isActive ? "update-modal__step--active" : ""}`}
                  >
                    <span className="update-modal__step-dot">
                      {isDone && !isActive ? "✓" : i + 1}
                    </span>
                    <span className="update-modal__step-label">
                      {STEP_LABELS[s] || s}
                    </span>
                  </div>
                );
              })}
            </div>

            {step === "restarting" && (
              <div className="update-modal__restarting">
                <span className="update-modal__spinner" />
                Reiniciando servidor...
              </div>
            )}

            <div className="update-modal__log" ref={logRef}>
              {logs.map((l, i) => (
                <div key={i} className="update-modal__log-line">
                  {l}
                </div>
              ))}
            </div>
          </div>
        )}

        {step === "error" && (
          <div className="update-modal__body">
            <div className="update-modal__error">
              {error || "Erro desconhecido"}
            </div>
            <div className="update-modal__actions">
              <button className="update-modal__btn update-modal__btn--primary" onClick={startUpdate}>
                Tentar Novamente
              </button>
              <button className="update-modal__btn update-modal__btn--secondary" onClick={onClose}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
