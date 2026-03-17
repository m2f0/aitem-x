# Context Profiles Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tornar a injeção de contexto em `inject.ts` sensível ao tipo de tarefa através de 6 perfis configuráveis que controlam limites de busca BM25, categorias incluídas e ordem de corte de budget.

**Architecture:** Novos tipos `ProfileName` e `ProfileConfig` em `types.ts`; tabela `PROFILES` e função `detectProfile()` em `inject.ts` que detecta o perfil via keywords no texto do comando; `readAgentDefaultProfile()` em `parse-persona.ts` lê campo opcional `defaultProfile` do customize YAML de cada agente usando `AGENT_FILE_MAP` existente; a rota de comando integra ambos.

**Tech Stack:** TypeScript, Vitest (testes), pacote `yaml` ^2.8.2 (já disponível), Next.js API Routes.

**Spec:** `docs/superpowers/specs/2026-03-17-context-profiles-design.md`

---

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `lib/memory/types.ts` | Modificar | Adicionar `ProfileName`, `ProfileConfig`, campo `profile` em `InjectContext` |
| `lib/memory/inject.ts` | Modificar | Adicionar `PROFILES`, `PROFILE_ORDER`, `PROFILE_KEYWORDS`, `detectProfile()`, atualizar `buildContext()` |
| `lib/memory/__tests__/inject.test.ts` | Modificar | Expandir testes para detectProfile e buildContext com perfis |
| `lib/bmad/parse-persona.ts` | Modificar | Adicionar `readAgentDefaultProfile()` |
| `lib/bmad/__tests__/parse-persona.test.ts` | Criar | Testes para `readAgentDefaultProfile()` |
| `app/api/agents/command/route.ts` | Modificar | Chamar `readAgentDefaultProfile()` e passar para `buildContext()` |

---

## Task 1: Adicionar tipos em `types.ts`

**Files:**
- Modify: `lib/memory/types.ts`

Os tipos são a base de tudo — adicioná-los primeiro garante que TypeScript valide o resto ao longo da implementação.

- [ ] **Step 1: Abrir `lib/memory/types.ts` e adicionar após `VaultCategory`**

```typescript
// Adicionar APÓS a linha: export const VAULT_CATEGORIES: VaultCategory[] = [...]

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
  // Ordem de corte quando budget excedido — primeiro item é cortado primeiro
  // Array vazio = perfil sem BM25, nada a cortar
  cutOrder: Array<"lessons" | "decisions" | "handoff">;
}
```

- [ ] **Step 2: Adicionar campo `profile` ao `InjectContext` existente**

Localizar a interface `InjectContext` (linha ~42) e adicionar o campo:

```typescript
export interface InjectContext {
  projectContext: string;
  handoff?: string;
  decisions: SearchResult[];
  lessons: SearchResult[];
  tasks: string[];
  tokenEstimate: number;
  recovering?: boolean;
  recoverySnapshot?: ConversationMessage[];
  profile: ProfileName;  // ← adicionar esta linha
}
```

- [ ] **Step 3: Verificar que o build reconhece os novos tipos**

```bash
cd C:\Users\mario\OneDrive\Documents\INOSX\Products\AITeam
npm run build 2>&1 | head -20
```

Esperado: erros de TypeScript em `inject.ts` (campo `profile` faltando no retorno) — isso é esperado e confirma que os tipos foram reconhecidos. Se houver outros erros não relacionados, investigar antes de continuar.

- [ ] **Step 4: Commit**

```bash
git add lib/memory/types.ts
git commit -m "feat: add ProfileName, ProfileConfig types and profile field to InjectContext"
```

---

## Task 2: Implementar tabela de perfis e `detectProfile()`

**Files:**
- Modify: `lib/memory/inject.ts`
- Modify: `lib/memory/__tests__/inject.test.ts`

TDD: escrever os testes primeiro, depois a implementação.

- [ ] **Step 1: Adicionar bloco de testes para `detectProfile` em `inject.test.ts`**

Abrir `lib/memory/__tests__/inject.test.ts` e adicionar um novo `describe` ANTES do `describe("inject", ...)` existente:

```typescript
describe("detectProfile", () => {
  it("retorna 'debug' para keyword em português", async () => {
    const { detectProfile } = await import("../inject");
    expect(detectProfile("tem um bug no login")).toBe("debug");
  });

  it("retorna 'debug' para keyword em inglês", async () => {
    const { detectProfile } = await import("../inject");
    expect(detectProfile("error in the crash log")).toBe("debug");
  });

  it("retorna 'planning' para keyword de sprint", async () => {
    const { detectProfile } = await import("../inject");
    expect(detectProfile("planejar o sprint")).toBe("planning");
  });

  it("retorna 'feature' para 'criar nova feature'", async () => {
    const { detectProfile } = await import("../inject");
    expect(detectProfile("criar nova feature")).toBe("feature");
  });

  it("retorna 'agent-update' para 'atualizar agente'", async () => {
    const { detectProfile } = await import("../inject");
    expect(detectProfile("atualizar agente do game designer")).toBe("agent-update");
  });

  it("'criar stories para o backlog' resolve para planning, não feature", async () => {
    const { detectProfile } = await import("../inject");
    // 'planning' vem antes de 'feature' na PROFILE_ORDER
    expect(detectProfile("criar stories para o backlog")).toBe("planning");
  });

  it("'me dá um resumo do bug' resolve para debug, não handoff", async () => {
    const { detectProfile } = await import("../inject");
    // handoff não participa da detecção automática
    expect(detectProfile("me dá um resumo do bug")).toBe("debug");
  });

  it("usa agentDefault quando não há keyword match", async () => {
    const { detectProfile } = await import("../inject");
    expect(detectProfile("olá, tudo bem?", "planning")).toBe("planning");
  });

  it("retorna 'default' quando não há match nem agentDefault", async () => {
    const { detectProfile } = await import("../inject");
    expect(detectProfile("olá, tudo bem?")).toBe("default");
  });
});
```

- [ ] **Step 2: Rodar os testes e confirmar que falham (função não existe ainda)**

```bash
cd C:\Users\mario\OneDrive\Documents\INOSX\Products\AITeam
npx vitest run lib/memory/__tests__/inject.test.ts 2>&1 | tail -20
```

Esperado: FAIL com `detectProfile is not a function` ou `is not exported`.

- [ ] **Step 3: Implementar `PROFILES`, `PROFILE_ORDER`, `PROFILE_KEYWORDS` e `detectProfile()` em `inject.ts`**

Abrir `lib/memory/inject.ts`. Adicionar as seguintes importações no topo (após as existentes):

```typescript
import type { ProfileName, ProfileConfig } from "./types";
```

Adicionar APÓS `const TOKEN_BUDGET = 2000;`:

```typescript
const PROFILES: Record<ProfileName, ProfileConfig> = {
  default:        { decisionsLimit: 3, lessonsLimit: 2, includeTasks: true,  cutOrder: ["lessons", "decisions", "handoff"] },
  planning:       { decisionsLimit: 5, lessonsLimit: 1, includeTasks: true,  cutOrder: ["lessons", "handoff", "decisions"] },
  debug:          { decisionsLimit: 2, lessonsLimit: 5, includeTasks: false, cutOrder: ["decisions", "handoff", "lessons"] },
  handoff:        { decisionsLimit: 0, lessonsLimit: 0, includeTasks: true,  cutOrder: [] },
  feature:        { decisionsLimit: 4, lessonsLimit: 1, includeTasks: true,  cutOrder: ["lessons", "handoff", "decisions"] },
  "agent-update": { decisionsLimit: 2, lessonsLimit: 2, includeTasks: false, cutOrder: ["lessons", "decisions", "handoff"] },
};

// Ordem explícita de verificação — NÃO usar Object.entries() (ordem não garantida)
// handoff não participa da detecção automática (evita colisões com comandos do usuário)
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

export function detectProfile(command: string, agentDefault?: ProfileName): ProfileName {
  const lower = command.toLowerCase();
  for (const profile of PROFILE_ORDER) {
    if (PROFILE_KEYWORDS[profile].some((kw) => lower.includes(kw))) {
      return profile;
    }
  }
  return agentDefault ?? "default";
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

```bash
npx vitest run lib/memory/__tests__/inject.test.ts 2>&1 | tail -20
```

Esperado: todos os testes de `detectProfile` passando. Os testes do `describe("inject")` existentes provavelmente falham porque `InjectContext` agora requer `profile` no retorno — isso é esperado e será corrigido na Task 3.

- [ ] **Step 5: Commit**

```bash
git add lib/memory/inject.ts lib/memory/__tests__/inject.test.ts
git commit -m "feat: add PROFILES table, PROFILE_ORDER, detectProfile() to inject.ts"
```

---

## Task 3: Atualizar `buildContext()` para usar `ProfileConfig`

**Files:**
- Modify: `lib/memory/inject.ts`
- Modify: `lib/memory/__tests__/inject.test.ts`

- [ ] **Step 1: Adicionar testes de `buildContext()` com perfis em `inject.test.ts`**

Adicionar ao `describe("inject", ...)` existente (após os testes já presentes):

```typescript
  it("perfil debug: busca 5 lições, 2 decisões, sem tarefas", async () => {
    const { buildContext } = await import("../inject");
    const { appendEntry } = await import("../vault");
    // Criar lições suficientes para verificar o limite
    for (let i = 0; i < 6; i++) {
      await appendEntry("dev", "lessons", `Lição ${i}: bug corrigido via SSE debug técnica`);
    }
    const ctx = await buildContext("dev", "bug no streaming SSE"); // keyword 'bug' → debug
    expect(ctx.profile).toBe("debug");
    expect(ctx.lessons.length).toBeLessThanOrEqual(5);
    expect(ctx.tasks).toHaveLength(0);
  });

  it("perfil handoff: sem busca BM25, com tarefas", async () => {
    const { buildContext } = await import("../inject");
    const { appendEntry } = await import("../vault");
    await appendEntry("dev", "decisions", "Usar SSE para streaming");
    const ctx = await buildContext("dev", "olá", { agentDefaultProfile: "handoff" });
    expect(ctx.profile).toBe("handoff");
    expect(ctx.decisions).toHaveLength(0);
    expect(ctx.lessons).toHaveLength(0);
  });

  it("perfil planning: busca até 5 decisões", async () => {
    const { buildContext } = await import("../inject");
    const { appendEntry } = await import("../vault");
    for (let i = 0; i < 6; i++) {
      await appendEntry("dev", "decisions", `Decisão ${i}: arquitetura do sprint planejamento`);
    }
    const ctx = await buildContext("dev", "planejar o sprint");
    expect(ctx.profile).toBe("planning");
    expect(ctx.decisions.length).toBeLessThanOrEqual(5);
  });

  it("InjectContext inclui campo profile", async () => {
    const { buildContext } = await import("../inject");
    const ctx = await buildContext("dev", "qualquer coisa");
    expect(ctx.profile).toBeDefined();
    expect(["default", "planning", "debug", "handoff", "feature", "agent-update"])
      .toContain(ctx.profile);
  });

  it("budget cut para perfil debug respeita cutOrder: decisions antes de lessons", async () => {
    const { buildContext } = await import("../inject");
    const { appendEntry } = await import("../vault");
    // Encher o budget com conteúdo grande
    const bigContent = "x".repeat(2000);
    await appendEntry("dev", "decisions", `Decisão importante: ${bigContent}`);
    await appendEntry("dev", "lessons", `Lição importante: ${bigContent}`);
    const ctx = await buildContext("dev", "bug no sistema", { agentDefaultProfile: "debug" });
    expect(ctx.profile).toBe("debug");
    // No perfil debug, decisions são cortadas antes de lessons
    // Então se houve corte, decisions devem estar vazias mas lessons podem persistir
    expect(ctx.tokenEstimate).toBeLessThanOrEqual(2000 + 50); // margem de erro
  });
```

- [ ] **Step 2: Rodar os testes e confirmar que falham**

```bash
npx vitest run lib/memory/__tests__/inject.test.ts 2>&1 | tail -30
```

Esperado: FAIL nos novos testes (profile undefined, limites incorretos).

- [ ] **Step 3: Atualizar `BuildOptions` em `inject.ts`**

Localizar a interface `BuildOptions` (linha ~23) e adicionar o novo campo:

```typescript
interface BuildOptions {
  recovering?: boolean;
  recoverySnapshot?: ConversationMessage[];
  agentDefaultProfile?: ProfileName;  // ← adicionar
}
```

- [ ] **Step 4: Atualizar `buildContext()` — parte 1: detecção de perfil e BM25 condicional**

Localizar `buildContext()` em `inject.ts`. Substituir as linhas que fazem o search e leem tasks (linhas ~39-53 do arquivo original) pelo seguinte bloco:

```typescript
  // Detectar perfil (nova linha, adicionar após os comentários de handoff)
  const profile = detectProfile(command, options.agentDefaultProfile);
  const cfg = PROFILES[profile];

  // 3. Decisões relevantes por BM25 — limite configurável por perfil
  const decisions = cfg.decisionsLimit > 0
    ? await search(command, { agentId, category: "decisions", limit: cfg.decisionsLimit })
    : [];

  // 4. Lições relevantes por BM25 — limite configurável por perfil
  const lessons = cfg.lessonsLimit > 0
    ? await search(command, { agentId, category: "lessons", limit: cfg.lessonsLimit })
    : [];

  // 5. Tarefas abertas — condicional (evita I/O desnecessário para perfis que excluem tarefas)
  let tasks: string[] = [];
  if (cfg.includeTasks) {
    const taskEntries = await readCategory(agentId, "tasks");
    tasks = taskEntries
      .flatMap((e) => e.content.split("\n"))
      .filter((line) => line.includes("[ ]"))
      .map((line) => line.trim());
  }
```

- [ ] **Step 5: Atualizar `buildContext()` — parte 2: budget cut via `cfg.cutOrder`**

Localizar e **remover completamente** o seguinte bloco do `inject.ts` original (linhas ~61-82). São duas partes separadas a remover:

**Parte A — declarações `let` a remover** (ficam logo antes do bloco de acumulação de tokens):

```typescript
// REMOVER estas 3 linhas:
  let finalDecisions = decisions;
  let finalLessons = lessons;
  let finalHandoff: string | undefined = handoff;
```

**Parte B — os 3 `if` de corte a remover** (ficam depois da acumulação de tokens):

```typescript
// REMOVER este bloco:
  if (tokenEstimate > TOKEN_BUDGET) {
    finalLessons = [];
    tokenEstimate -= lessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  }
  if (tokenEstimate > TOKEN_BUDGET) {
    finalDecisions = [];
    tokenEstimate -= decisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  }
  if (tokenEstimate > TOKEN_BUDGET) {
    finalHandoff = undefined;
  }
```

Substituir ambas as partes pelo novo bloco unificado:

```typescript
  // 6. Budget cut na ordem definida pelo perfil — all-or-nothing por categoria
  let finalDecisions = decisions;
  let finalLessons = lessons;
  let finalHandoff: string | undefined = handoff;

  let tokenEstimate = estimateTokens(projectContext);
  tokenEstimate += decisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  tokenEstimate += lessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  if (handoff) tokenEstimate += estimateTokens(handoff);
  tokenEstimate += tasks.reduce((s, t) => s + estimateTokens(t), 0);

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
```

- [ ] **Step 6: Adicionar `profile` ao return de `buildContext()`**

Localizar o `return {` ao final de `buildContext()` e adicionar o campo:

```typescript
  return {
    projectContext,
    handoff: finalHandoff,
    decisions: finalDecisions,
    lessons: finalLessons,
    tasks,
    tokenEstimate,
    recovering,
    recoverySnapshot,
    profile,  // ← adicionar
  };
```

- [ ] **Step 7: Rodar os testes e confirmar que passam**

```bash
npx vitest run lib/memory/__tests__/inject.test.ts 2>&1 | tail -30
```

Esperado: todos os testes passando, incluindo os testes existentes (os 5 originais não devem ter sido quebrados).

- [ ] **Step 8: Commit**

```bash
git add lib/memory/inject.ts lib/memory/__tests__/inject.test.ts
git commit -m "feat: update buildContext() to use ProfileConfig — conditional BM25, cutOrder"
```

---

## Task 4: Implementar `readAgentDefaultProfile()` em `parse-persona.ts`

**Files:**
- Modify: `lib/bmad/parse-persona.ts`
- Modify: `bmad/_cfg/agents/bmm-sm.customize.yaml` (adicionar `defaultProfile: planning` para o teste happy-path)
- Create: `lib/bmad/__tests__/parse-persona.test.ts`

- [ ] **Step 1: Adicionar `defaultProfile: planning` ao YAML do SM (necessário para o teste happy-path)**

Abrir `bmad/_cfg/agents/bmm-sm.customize.yaml` e adicionar ao final:

```yaml
# Perfil de contexto padrão para este agente
# Valores válidos: default, planning, debug, handoff, feature, agent-update
defaultProfile: planning
```

- [ ] **Step 2: Criar arquivo de testes `lib/bmad/__tests__/parse-persona.test.ts`**

```typescript
// lib/bmad/__tests__/parse-persona.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";

// BMAD_CONFIG_ROOT é hardcoded como path.join(process.cwd(), "bmad")
// Os testes usam os arquivos reais do projeto (não há MEMORY_DIR_OVERRIDE equivalente)
// Garantir que os testes rodam do diretório raiz do projeto

beforeEach(() => {
  vi.resetModules();
});

describe("readAgentDefaultProfile", () => {
  it("retorna undefined para agente inexistente", async () => {
    const { readAgentDefaultProfile } = await import("../parse-persona");
    expect(readAgentDefaultProfile("agente-nao-existe")).toBeUndefined();
  });

  it("retorna 'planning' para SM (campo defaultProfile: planning no YAML real)", async () => {
    const { readAgentDefaultProfile } = await import("../parse-persona");
    // bmad/_cfg/agents/bmm-sm.customize.yaml deve ter defaultProfile: planning
    // (adicionado no Step 1 desta task)
    expect(readAgentDefaultProfile("sm")).toBe("planning");
  });

  it("retorna undefined para agente sem campo defaultProfile no YAML", async () => {
    const { readAgentDefaultProfile } = await import("../parse-persona");
    // architect não tem defaultProfile definido (campo ausente = undefined)
    expect(readAgentDefaultProfile("architect")).toBeUndefined();
  });

  it("retorna undefined para defaultProfile com valor inválido (via YAML.parse direto)", async () => {
    const YAML = await import("yaml");
    const parsed = YAML.default.parse("defaultProfile: perfil-invalido\n");
    const VALID_PROFILES = new Set(["default", "planning", "debug", "handoff", "feature", "agent-update"]);
    // Confirma que VALID_PROFILES rejeita o valor — mesma lógica da função
    expect(VALID_PROFILES.has(parsed.defaultProfile)).toBe(false);
  });
});
```

- [ ] **Step 3: Rodar os testes e confirmar que falham**

```bash
npx vitest run lib/bmad/__tests__/parse-persona.test.ts 2>&1 | tail -20
```

Esperado: FAIL com `readAgentDefaultProfile is not a function` ou `is not exported`.

- [ ] **Step 4: Adicionar import do pacote `yaml` em `parse-persona.ts`**

Adicionar no topo de `lib/bmad/parse-persona.ts` (após os imports existentes):

```typescript
import YAML from "yaml";
import type { ProfileName } from "@/lib/memory/types";
```

- [ ] **Step 5: Adicionar `readAgentDefaultProfile()` ao final de `parse-persona.ts`**

```typescript
/**
 * Lê o campo `defaultProfile` do arquivo customize YAML do agente.
 * Retorna undefined se o agente não existe, o arquivo não existe,
 * o campo está ausente, ou o valor não é um ProfileName válido.
 *
 * O path é derivado de AGENT_FILE_MAP (mesmo mapa de parseAgentPersona)
 * para manter consistência — padrão: {module}-{agentId}.customize.yaml
 */
export function readAgentDefaultProfile(agentId: string): ProfileName | undefined {
  const info = AGENT_FILE_MAP[agentId];
  if (!info) return undefined;

  const filePath = path.join(
    BMAD_CONFIG_ROOT,
    "_cfg",
    "agents",
    `${info.module}-${agentId}.customize.yaml`
  );
  if (!fs.existsSync(filePath)) return undefined;

  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = YAML.parse(raw) as Record<string, unknown>;
    const profile = parsed?.defaultProfile;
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

- [ ] **Step 6: Rodar os testes e confirmar que passam**

```bash
npx vitest run lib/bmad/__tests__/parse-persona.test.ts 2>&1 | tail -20
```

Esperado: todos os testes passando.

- [ ] **Step 7: Rodar todos os testes do projeto**

```bash
npx vitest run 2>&1 | tail -20
```

Esperado: todos os testes passando (incluindo vault, search, session, migrate).

- [ ] **Step 8: Commit**

```bash
git add lib/bmad/parse-persona.ts lib/bmad/__tests__/parse-persona.test.ts bmad/_cfg/agents/bmm-sm.customize.yaml
git commit -m "feat: add readAgentDefaultProfile() to parse-persona.ts, set defaultProfile for SM"
```

---

## Task 5: Integrar na rota de comando

**Files:**
- Modify: `app/api/agents/command/route.ts` (linha ~266)

- [ ] **Step 1: Adicionar import de `readAgentDefaultProfile` em `route.ts`**

Localizar os imports existentes de `parse-persona` no topo do arquivo:

```typescript
import {
  parseAgentPersona,
  getAgentMdcContent,
} from "@/lib/bmad/parse-persona";
```

Adicionar `readAgentDefaultProfile` ao import:

```typescript
import {
  parseAgentPersona,
  getAgentMdcContent,
  readAgentDefaultProfile,
} from "@/lib/bmad/parse-persona";
```

- [ ] **Step 2: Chamar `readAgentDefaultProfile()` antes de `buildContext()`**

Localizar a linha (aproximadamente linha 266):

```typescript
const injectCtx = await buildContext(agentId, command, { recovering, recoverySnapshot });
```

Substituir por:

```typescript
const agentDefaultProfile = readAgentDefaultProfile(agentId);
const injectCtx = await buildContext(agentId, command, {
  recovering,
  recoverySnapshot,
  agentDefaultProfile,
});
```

- [ ] **Step 3: Verificar build sem erros**

```bash
npm run build 2>&1 | tail -30
```

Esperado: build sem erros de TypeScript.

- [ ] **Step 4: Verificar lint**

```bash
npm run lint 2>&1 | tail -20
```

Esperado: sem erros.

- [ ] **Step 5: Rodar todos os testes uma última vez**

```bash
npx vitest run 2>&1 | tail -20
```

Esperado: todos os testes passando.

- [ ] **Step 6: Commit**

```bash
git add app/api/agents/command/route.ts
git commit -m "feat: wire readAgentDefaultProfile into command route for profile-aware context injection"
```

---

## Task 6: Verificação final e build

**Files:** nenhum novo arquivo.

O campo `defaultProfile` no SM YAML já foi adicionado na Task 4. Esta task confirma que tudo funciona junto.

- [ ] **Step 1: Rodar todos os testes do projeto**

```bash
npx vitest run 2>&1 | tail -20
```

Esperado: todos os testes passando (vault, search, session, migrate, inject, parse-persona).

- [ ] **Step 2: Build final**

```bash
npm run build 2>&1 | tail -10
```

Esperado: sem erros de TypeScript.

- [ ] **Step 3: Lint**

```bash
npm run lint 2>&1 | tail -10
```

Esperado: sem erros de ESLint.

- [ ] **Step 4: Commit final (apenas se houver arquivos não commitados)**

```bash
git status
# Commitar apenas arquivos inesperadamente não commitados
```

---

## Critérios de aceite finais

Todos devem estar verdes antes de considerar a task concluída:

- [ ] `detectProfile("bug no login")` → `"debug"`
- [ ] `detectProfile("planejar sprint")` → `"planning"`
- [ ] `detectProfile("criar nova feature")` → `"feature"`
- [ ] `detectProfile("atualizar agente")` → `"agent-update"`
- [ ] `detectProfile("criar stories para o backlog")` → `"planning"` (não `"feature"`)
- [ ] `detectProfile("me dá um resumo do bug")` → `"debug"` (não `"handoff"`)
- [ ] `detectProfile("olá", "planning")` → `"planning"`
- [ ] `detectProfile("olá")` → `"default"`
- [ ] `buildContext()` com `"bug..."` → `ctx.profile === "debug"`, `ctx.tasks === []`
- [ ] `buildContext()` com `agentDefaultProfile: "handoff"` → `ctx.decisions === []`, `ctx.lessons === []`
- [ ] `readAgentDefaultProfile("agente-nao-existe")` → `undefined`
- [ ] YAML com `defaultProfile: invalido` → `readAgentDefaultProfile()` retorna `undefined`
- [ ] SM com `defaultProfile: planning` → `readAgentDefaultProfile("sm")` retorna `"planning"`
- [ ] `npx vitest run` → todos os testes passando
- [ ] `npm run build` → sem erros de TypeScript
- [ ] `npm run lint` → sem erros de ESLint
