# Guia de Desenvolvimento — AITeam-X

Instruções completas para configuração do ambiente, desenvolvimento local e fluxo de trabalho.

---

## Pré-requisitos

| Requisito | Versão Mínima | Verificação |
|-----------|---------------|-------------|
| Node.js | 18.x | `node --version` |
| npm | 9.x (vem com Node 18) | `npm --version` |
| Cursor IDE | Última versão | Necessário para comunicação com agentes |
| Cursor Agent CLI | Automático (detectado em `~/.cursor-agent/` ou `~/.local/share/cursor-agent/`) | Verificado pelo health check |

---

## Instalação

```bash
# 1. Clonar o repositório
git clone https://github.com/INOSX/AITeam.git
cd AITeam

# 2. Instalar dependências
npm install

# 3. Executar wizard de configuração
npm run setup

# 4. Iniciar servidor de desenvolvimento
npm run dev
```

O wizard de configuração (`npm run setup`) cria o arquivo `aiteam.config.json` com:
- `bmadRoot` — caminho raiz do BMAD
- `locations` — mapeamento módulo → sala (conference/office/kitchen/workspace)
- `projectName`, `user`, `language`
- `setupComplete: true`

---

## Comandos Disponíveis

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Servidor de desenvolvimento em `http://localhost:3000` |
| `npm run dev:clean` | Dev server com limpeza automática de cache `.next` e kill de processos na porta |
| `npm run build` | Build de produção seguro (via `safe-build.mjs` — mata dev server, limpa cache, builda) |
| `npm run start` | Servidor de produção |
| `npm run lint` | Verificação ESLint |
| `npm run test` | Executa testes (Vitest) |
| `npm run test:watch` | Testes em modo watch |
| `npm run setup` | Wizard interativo de configuração |

---

## Estrutura do Projeto

O projeto segue a convenção do Next.js 15 App Router:

- **`app/`** — Páginas, layouts e API routes
- **`components/`** — Componentes React (client-side)
- **`lib/`** — Lógica de negócio e utilitários (server + client)
- **`public/`** — Assets estáticos
- **`docs/`** — Documentação + estado runtime (file-system DB)
- **`scripts/`** — Utilitários CLI (`cli.mjs`, `clean-start.mjs`, `safe-build.mjs`)
- **`hooks/`** — React hooks customizados (`useVersionCheck.ts`)

---

## Variáveis de Ambiente

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `AITEAM_BMAD_ROOT` | Não | Sobrescreve `bmadRoot` da config (prioridade máxima) |

Não há arquivo `.env` obrigatório — toda configuração é feita via `aiteam.config.json`.

---

## Estilização

O projeto **não usa Tailwind CSS**. Toda estilização está em `app/globals.css` (~5.900 linhas) usando:

- **CSS Custom Properties** para temas e cores
- **Fonte VT323** (pixel art) carregada via `next/font/google`
- **Temas:** chibi, hybrid (com variantes dia/noite via `data-time`)
- **Sem pré-processador** — CSS puro com variáveis nativas

---

## Testes

O projeto usa **Vitest** com cobertura V8:

```bash
npm run test          # Execução única
npm run test:watch    # Modo watch
```

Testes existentes estão em `lib/memory/__tests__/`:
- `inject.test.ts` — Injeção de contexto
- `migrate.test.ts` — Migração de formato legado
- `search.test.ts` — Busca MiniSearch
- `session.test.ts` — Recuperação de sessão
- `vault.test.ts` — CRUD do vault

---

## Validação de Mudanças

Sem suite de testes automatizados completa. Validar via:

```bash
npm run lint     # Verificar erros de lint
npm run build    # Verificar erros de compilação
```

---

## Fluxo de Dados

```text
Browser ──fetch()──→ API Routes ──spawn()──→ Cursor Agent CLI
   │                    │                        │
   │◄──SSE stream──────│◄──stdout stream────────│
   │                    │
   │──fetch()──→ API Routes ──fs.read/write──→ File System
   │                    │                     (JSON/YAML/MD)
   │◄──JSON response───│
   │
   │──EventSource──→ /api/session/stream
   │◄──SSE push─────│ (heartbeat 15s)
```

---

## Persistência

O projeto usa **file system como banco de dados**:

| Arquivo | Formato | Propósito |
|---------|---------|-----------|
| `aiteam.config.json` | JSON | Configuração da aplicação |
| `docs/sprint-status.yaml` | YAML | Estado do sprint |
| `docs/session-state.json` | JSON | Workflow/party mode ativo |
| `docs/chat-sessions.json` | JSON | Mapa agentId → chatId |
| `.memory/_project.md` | Markdown | Contexto compartilhado do projeto |
| `.memory/{agent-id}/` | Markdown | Vault de memória por agente |
| `.memory/conversations/` | JSON | Histórico de conversas |

---

## Linting

Configuração ESLint mínima estendendo `next/core-web-vitals`:

```json
{
  "extends": "next/core-web-vitals"
}
```

---

## Convenções de Código

| Categoria | Convenção |
|-----------|-----------|
| Componentes React | `PascalCase.tsx` |
| Hooks | `camelCase` com prefixo `use` |
| Parsers BMAD | `parse-{entity}.ts` |
| IDs de agentes | `kebab-case` |
| API routes | `app/api/{resource}/route.ts` |
| Tipos | Centralizados em `lib/types.ts` |

---

## CI/CD

Pipeline GitHub Actions presente em `.github/`:
- `FUNDING.yml` — configuração de sponsorship

Não há pipeline de CI/CD automatizado configurado. Recomenda-se:

1. Adicionar workflow de lint + build + test
2. Configurar deploy via Vercel (Next.js nativo)

---

## Troubleshooting

### Health Check Falha

O app executa `checkHealth()` em cada request à rota raiz:

1. **BMAD não encontrado** → Execute `npm run setup`
2. **Cursor Agent CLI não encontrado** → Instale o Cursor e abra o projeto
3. **Config ausente** → Execute `npm run setup`

### Permissão do Diretório de Chats

Se o agente CLI falhar com `EACCES`:

```bash
sudo chown -R $(whoami):staff ~/.cursor/chats/
```

### Porta 3000 em Uso

```bash
lsof -i :3000   # Identificar processo
kill -9 <PID>   # Encerrar
```

### CSS Não Carrega / Página Sem Estilo

Causado por corrupção do cache `.next`. Solução definitiva:

```bash
npm run dev:clean   # Mata processos, limpa .next, reinicia
```

Ou manualmente:

```bash
rm -rf .next && npm run dev
```

O script `scripts/clean-start.mjs` automatiza esses passos para evitar conflitos de porta e cache corrompido.
