import { checkHealth } from "@/lib/health";
import { SetupRefreshButton } from "./SetupRefreshButton";

export default async function SetupPage() {
  const health = await checkHealth();

  if (health.setupComplete) {
    // Redirect to dashboard via meta — avoids Next.js redirect loop
    return (
      <html>
        <head>
          <meta httpEquiv="refresh" content="0;url=/" />
        </head>
        <body />
      </html>
    );
  }

  return (
    <div className="setup-page">
      <h1 className="setup-title">AITEAM-X — Setup</h1>

      <div className="setup-section">
        <h2>Status do Sistema</h2>
        <div className="health-grid">
          <HealthRow
            label="BMAD"
            ok={health.bmad.found}
            detail={
              health.bmad.found
                ? `v${health.bmad.version} — ${health.bmad.agentCount} agentes em ${health.bmad.root}`
                : `Não encontrado em ${health.bmad.root}`
            }
          />
          <HealthRow
            label="Cursor CLI"
            ok={health.cursorCli.found}
            detail={
              health.cursorCli.found
                ? health.cursorCli.path
                : "Não encontrado"
            }
          />
          <HealthRow
            label="Config"
            ok={health.config.exists}
            warn={!health.config.exists}
            detail={
              health.config.exists
                ? "aiteam.config.json presente"
                : "Usando configuração padrão"
            }
          />
        </div>
      </div>

      {health.issues.length > 0 && (
        <div className="setup-section">
          <h2>Ações Necessárias</h2>
          <ul className="issue-list">
            {health.issues.map((issue, i) => (
              <li key={i} className={`issue issue--${issue.level}`}>
                <span className="issue-icon">
                  {issue.level === "error" ? "✗" : "⚠"}
                </span>
                <span className="issue-message">{issue.message}</span>
                <span className="issue-action">→ {issue.action}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="setup-section">
        <h2>Como Configurar</h2>
        <p>Execute no terminal, na pasta do projeto:</p>
        <pre className="setup-command">npm run setup</pre>
        <p className="setup-hint">
          O wizard guiará você pela configuração em cerca de 2 minutos.
        </p>
      </div>

      <SetupRefreshButton />
    </div>
  );
}

function HealthRow({
  label,
  ok,
  warn = false,
  detail,
}: {
  label: string;
  ok: boolean;
  warn?: boolean;
  detail: string;
}) {
  const icon = ok ? "✓" : warn ? "⚠" : "✗";
  const cls = ok ? "health-ok" : warn ? "health-warn" : "health-error";
  return (
    <div className={`health-row ${cls}`}>
      <span className="health-icon">{icon}</span>
      <span className="health-label">{label}</span>
      <span className="health-detail">{detail}</span>
    </div>
  );
}
