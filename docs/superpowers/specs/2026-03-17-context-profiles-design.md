# Context Profiles — Design Spec

**Data:** 2026-03-17
**Sub-projeto:** #1 de 3 — Perfis de Contexto para Injeção de Memória
**Status:** Aprovado pelo usuário

---

## Objetivo

Tornar a injeção de contexto em `lib/memory/inject.ts` sensível ao tipo de tarefa. Hoje `buildContext()` usa sempre a mesma estratégia (projeto + handoff + 3 decisões + 2 lições + tarefas), independente de o usuário estar debugando um bug, planejando um sprint ou criando um novo recurso.

A melhoria introduz 6 perfis de contexto que controlam: quais categorias incluir, os limites de busca BM25, e a ordem de prioridade no budget de tokens.

---

## Escopo

**In scope:**
- 6 perfis tipados em TypeScript (`default`, `planning`, `debug`, `handoff`, `feature`, `agent-update`)
- Detecção automática por keyword matching no texto do comando (pt-BR + inglês)
- Campo opcional `defaultProfile` nos manifests YAML dos agentes (`bmad/_cfg/agents/*.customize.yaml`)
- Ordem de corte configurável por perfil quando o budget de 2.000 tokens é excedido
- Nova função `readAgentDefaultProfile(agentId)` em `lib/bmad/parse-persona.ts`

**Out of scope:**
- UI para seleção manual de perfil pelo usuário
- Perfis dinâmicos criados pelo usuário
- Alteração do budget de tokens por perfil

---

## Arquitetura

### Arquivos modificados

| Arquivo | Mudança |
|---|---|
| `lib/memory/types.ts` | +`ProfileName`, +`ProfileConfig`, campo `profile` em `InjectContext` |
| `lib/memory/inject.ts` | +`PROFILES`, +`PROFILE_ORDER`, +`PROFILE_KEYWORDS`, +`detectProfile()`, atualiza `buildContext()` |
| `lib/bmad/parse-persona.ts` | +`readAgentDefaultProfile()`, +campo `defaultProfile` em `AgentPersona` |
| `app/api/agents/command/route.ts` | Chama `readAgentDefaultProfile()`, passa para `buildContext()` |
| `bmad/_cfg/agents/*.customize.yaml` | Campo opcional `defaultProfile` por agente (top-level key) |

**Sem novos arquivos. Sem novas dependências** — o pacote `yaml` (^2.8.2) já está em `package.json`.

### Constraint: `buildContext()` só é chamado em novas sessões

A rota `/api/agents/command` só invoca `buildContext()` na branch `!chatId` (nova sessão). Em sessões retomadas (`chatId` existente), apenas o texto do comando é enviado sem injeção de contexto — comportamento pré-existente. Os perfis de contexto se aplicam **exclusivamente ao início de cada sessão**, não a mensagens subsequentes. Os critérios de aceite e testes devem ser interpretados nesse escopo.

### Fluxo de resolução do perfil

```
comando do usuário
       │
       ▼
detectProfile(command, agentDefaultProfile?)
       │
       ├─ keyword match no texto? → perfil detectado
       │    (verificação em ordem explícita via PROFILE_ORDER)
       │
       ├─ sem match + agente tem defaultProfile no YAML? → usa defaultProfile
       │
       └─ nenhum dos dois → "default"
       │
       ▼
buildContext() aplica ProfileConfig: limites, categorias, ordem de corte
```

---

## Novos tipos (`lib/memory/types.ts`)

```typescript
export type ProfileName =
  | "default"
  | "planning"
  | "debug"
  | "handoff"
  | "feature"
  | "agent-update";

export interface ProfileConfig {
  decisionsLimit: number;
  lessonsLimit: number;
  includeTasks: boolean;
  // Ordem de corte quando budget excedido (primeiro = cortado primeiro)
  // Array vazio = nenhum corte aplicável (perfil sem BM25)
  cutOrder: Array<"lessons" | "decisions" | "handoff">;
}

// InjectContext — campo adicional (adicionar ao interface existente):
// profile: ProfileName;
```

---

## Definição dos 6 perfis

| Perfil | decisionsLimit | lessonsLimit | includeTasks | cutOrder |
|---|---|---|---|---|
| `default` | 3 | 2 | true | lessons → decisions → handoff |
| `planning` | 5 | 1 | true | lessons → handoff → decisions |
| `debug` | 2 | 5 | false | decisions → handoff → lessons |
| `handoff` | 0 | 0 | true | `[]` (sem BM25, nada a cortar) |
| `feature` | 4 | 1 | true | lessons → handoff → decisions |
| `agent-update` | 2 | 2 | false | lessons → decisions → handoff |

**Raciocínio por perfil:**
- `debug` — lições são o ativo mais valioso (bugs já resolvidos); tarefas são ruído; lições são as últimas a serem cortadas
- `planning` — mais decisões para buscar padrões históricos; handoff não é cortado antes das decisões
- `handoff` — mínimo para continuidade; sem BM25 (custo zero); `cutOrder: []` pois não há results BM25 para cortar
- `feature` — decisões arquiteturais são críticas para consistência do novo recurso
- `agent-update` — contexto balanceado; tarefas não ajudam a atualizar persona/workflow (o que se quer é entender o estado atual do agente, não o que ele tem para fazer)

---

## Detecção automática por keywords

### Regra crítica: perfil `handoff` NÃO participa da detecção automática

O perfil `handoff` é acionado **apenas via `defaultProfile`** no YAML do agente, nunca por keywords. Isso evita colisões com comandos legítimos de usuário como "me dá um resumo do que decidimos" ou "fechar esse bug", que contêm palavras como `"resumo"`, `"fechar"`, mas não representam uma operação de handoff de sessão.

### Ordem de verificação explícita

```typescript
// Ordem explícita — NÃO usar Object.entries() cujo resultado não é garantido
const PROFILE_ORDER: Array<Exclude<ProfileName, "default" | "handoff">> = [
  "debug",
  "planning",
  "feature",
  "agent-update",
];

const PROFILE_KEYWORDS: Record<typeof PROFILE_ORDER[number], string[]> = {
  debug: [
    "bug", "erro", "error", "crash", "falha", "fail", "broken",
    "fix", "problema", "debug", "não funciona", "quebrando",
  ],
  planning: [
    "plan", "sprint", "estima", "roadmap", "priori", "backlog",
    "story", "planejar", "planejamento",
  ],
  feature: [
    "criar", "create", "novo recurso", "new feature", "implement",
    "adicionar funcionalidade", "add feature", "funcionalidade", "recurso",
    "construir", "build feature",
  ],
  "agent-update": [
    "atualizar agente", "update agent", "customize agente", "customizar agente",
    "configurar agente", "editar persona", "edit persona",
  ],
};

function detectProfile(command: string, agentDefault?: ProfileName): ProfileName {
  const lower = command.toLowerCase();
  for (const profile of PROFILE_ORDER) {
    if (PROFILE_KEYWORDS[profile].some((kw) => lower.includes(kw))) {
      return profile;
    }
  }
  return agentDefault ?? "default";
}
```

**Nota sobre colisões:** keywords de `feature` foram tornadas mais específicas (`"novo recurso"` em vez de `"novo"`, `"new feature"` em vez de `"new"`) para reduzir falsos positivos. O caso `"criar stories para o backlog"` agora resolve corretamente para `planning` (verificado antes de `feature` na `PROFILE_ORDER`).

---

## Integração com `parse-persona.ts`

### Campo no YAML (`bmad/_cfg/agents/*.customize.yaml`)

`defaultProfile` é um campo top-level opcional no arquivo de customização:

```yaml
# bmad/_cfg/agents/bmm-sm.customize.yaml
agent:
  metadata:
    name: ""

# ... campos existentes ...

# Novo campo — opcional, sem breaking change:
defaultProfile: planning
```

### Nova função `readAgentDefaultProfile()`

A `parseAgentPersona()` atual lê arquivos `.mdc` em `.cursor/rules/bmad/{module}/agents/`. Os customize YAMLs ficam em `bmad/_cfg/agents/` com formato `{module}-{agentId}.customize.yaml`.

Adicionar função separada (sem alterar a assinatura da existente):

```typescript
// lib/bmad/parse-persona.ts

import YAML from "yaml"; // pacote "yaml" ^2.8.2 já presente em package.json

// Deriva o caminho do customize YAML a partir do AGENT_FILE_MAP existente
// (mesmo mapa usado por parseAgentPersona), eliminando duplicação.
// Padrão de nome: {module}-{agentId}.customize.yaml
// Ex: agentId "bmad-master", module "core" → "core-bmad-master.customize.yaml"
export function readAgentDefaultProfile(agentId: string): ProfileName | undefined {
  const info = AGENT_FILE_MAP[agentId]; // mapa já definido no mesmo arquivo
  if (!info) return undefined;

  const filePath = path.join(
    BMAD_CONFIG_ROOT, "_cfg", "agents", `${info.module}-${agentId}.customize.yaml`
  );
  if (!fs.existsSync(filePath)) return undefined;

  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = YAML.parse(raw) as Record<string, unknown>;
    const profile = parsed?.defaultProfile;
    // Validar contra os valores conhecidos antes de fazer cast
    // para evitar que typos no YAML propaguem um ProfileName inválido
    const VALID_PROFILES = new Set<string>([
      "default", "planning", "debug", "handoff", "feature", "agent-update",
    ]);
    if (typeof profile === "string" && VALID_PROFILES.has(profile)) {
      return profile as ProfileName;
    }
  } catch {
    // YAML inválido — ignora silenciosamente
  }
  return undefined;
}
```

**Nota:** o pacote `yaml` (^2.8.2) já está em `package.json` — nenhuma dependência nova necessária. Novos agentes adicionados a `AGENT_FILE_MAP` são automaticamente suportados por `readAgentDefaultProfile()` sem alterar nenhum mapa separado.

---

## Mudanças em `inject.ts`

### `BuildOptions` — campo adicional

```typescript
interface BuildOptions {
  recovering?: boolean;
  recoverySnapshot?: ConversationMessage[];
  agentDefaultProfile?: ProfileName;  // novo
}
```

### `buildContext()` — mudanças cirúrgicas

O `readCategory()` para tarefas deve ser **condicionalmente executado** (não apenas condicionalmente usado), para evitar I/O desnecessário nos perfis que excluem tarefas:

```typescript
export async function buildContext(
  agentId: string,
  command: string,
  options: BuildOptions = {}
): Promise<InjectContext> {
  const profile = detectProfile(command, options.agentDefaultProfile);
  const cfg = PROFILES[profile];

  // Projeto sempre incluído
  const projectContext = fs.existsSync(projectPath())
    ? fs.readFileSync(projectPath(), "utf-8")
    : "";

  // Handoff sempre incluído (o último)
  const handoffs = await readCategory(agentId, "handoffs");
  const handoff = handoffs[0]?.content;

  // BM25 — executado condicionalmente para evitar I/O desnecessário
  const decisions = cfg.decisionsLimit > 0
    ? await search(command, { agentId, category: "decisions", limit: cfg.decisionsLimit })
    : [];
  const lessons = cfg.lessonsLimit > 0
    ? await search(command, { agentId, category: "lessons", limit: cfg.lessonsLimit })
    : [];

  // Tarefas — readCategory() chamada condicionalmente (não apenas resultado descartado)
  let tasks: string[] = [];
  if (cfg.includeTasks) {
    const taskEntries = await readCategory(agentId, "tasks");
    tasks = taskEntries
      .flatMap((e) => e.content.split("\n"))
      .filter((line) => line.includes("[ ]"))
      .map((line) => line.trim());
  }

  // Recovery (lógica existente)
  const checkpoint = await recover(agentId);
  const recovering = options?.recovering ?? !!checkpoint;
  const recoverySnapshot = options?.recoverySnapshot ?? checkpoint?.messages;

  // Budget cut na ordem de cfg.cutOrder — corte all-or-nothing por categoria
  let finalDecisions = decisions;
  let finalLessons = lessons;
  let finalHandoff: string | undefined = handoff;

  let tokenEstimate = estimateTokens(projectContext);
  tokenEstimate += decisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  tokenEstimate += lessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  if (handoff) tokenEstimate += estimateTokens(handoff);
  tokenEstimate += tasks.reduce((s, t) => s + estimateTokens(t), 0);

  // Itera cutOrder em ordem; para assim que o budget for respeitado
  for (const category of cfg.cutOrder) {
    if (tokenEstimate <= TOKEN_BUDGET) break;
    switch (category) {
      case "lessons":
        tokenEstimate -= finalLessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
        finalLessons = [];
        break;
      case "decisions":
        tokenEstimate -= finalDecisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
        finalDecisions = [];
        break;
      case "handoff":
        if (finalHandoff) tokenEstimate -= estimateTokens(finalHandoff);
        finalHandoff = undefined;
        break;
    }
  }

  return {
    projectContext,
    handoff: finalHandoff,
    decisions: finalDecisions,
    lessons: finalLessons,
    tasks,
    tokenEstimate,
    recovering,
    recoverySnapshot,
    profile,  // novo campo
  };
}
```

---

## Integração na rota de comando

`app/api/agents/command/route.ts` — adicionar antes de chamar `buildContext()`:

```typescript
import { readAgentDefaultProfile } from "@/lib/bmad/parse-persona";

// Dentro do handler:
const agentDefaultProfile = readAgentDefaultProfile(agentId);
const ctx = await buildContext(agentId, command, { agentDefaultProfile });
```

---

## Testes (`lib/memory/__tests__/inject.test.ts`)

| Caso de teste | Verifica |
|---|---|
| `detectProfile("bug no login")` | retorna `"debug"` |
| `detectProfile("planejar sprint")` | retorna `"planning"` |
| `detectProfile("criar nova feature")` | retorna `"feature"` |
| `detectProfile("atualizar agente")` | retorna `"agent-update"` |
| `detectProfile("olá", "planning")` | retorna `"planning"` (default do agente) |
| `detectProfile("olá")` | retorna `"default"` |
| `detectProfile("criar stories para o backlog")` | retorna `"planning"` (não `"feature"`) |
| `detectProfile("me dá um resumo do bug")` | retorna `"debug"` (não `"handoff"`) |
| `buildContext()` com perfil `debug` | `lessonsLimit=5`, `includeTasks=false`, `readCategory("tasks")` não é chamado |
| `buildContext()` com perfil `handoff` | `decisions=[]`, `lessons=[]`, `search()` não é chamado |
| `buildContext()` com perfil `planning` | `decisionsLimit=5`, `cutOrder` respeita `lessons → handoff → decisions` |
| Budget excedido, perfil `debug` | decisions cortadas antes de lessons |
| `readAgentDefaultProfile("sm")` com YAML contendo `defaultProfile: planning` | retorna `"planning"` |
| `readAgentDefaultProfile("sm")` com YAML sem `defaultProfile` | retorna `undefined` |
| `readAgentDefaultProfile("agente-inexistente")` | retorna `undefined` sem erro |

---

## Critérios de aceite

- [ ] `detectProfile()` usa `PROFILE_ORDER` explícita — não `Object.entries()`
- [ ] Perfil `handoff` não está na detecção automática por keywords
- [ ] `detectProfile()` retorna o perfil correto para keywords em pt-BR e inglês
- [ ] `"criar stories para o backlog"` detecta `planning`, não `feature`
- [ ] Agente com `defaultProfile` no YAML usa esse perfil quando não há keyword match
- [ ] Perfil `debug` injeta 5 lições, 2 decisões, sem tarefas; `readCategory("tasks")` não é chamado
- [ ] Perfil `handoff` injeta apenas projeto + handoff + tarefas (sem chamadas a `search()`)
- [ ] `cutOrder: []` para perfil `handoff` não causa erros
- [ ] Budget cut respeita a `cutOrder` do perfil ativo
- [ ] `InjectContext.profile` expõe o perfil resolvido
- [ ] Agentes sem `defaultProfile` no YAML continuam funcionando com perfil `default`
- [ ] YAML com `defaultProfile: typo-invalido` retorna `undefined` (não propaga perfil inválido)
- [ ] Nova sessão para agente com `defaultProfile: planning` no YAML resulta em contexto construído com perfil `planning`
- [ ] Todos os testes passam: `npx vitest run`
- [ ] Build sem erros: `npm run build`
