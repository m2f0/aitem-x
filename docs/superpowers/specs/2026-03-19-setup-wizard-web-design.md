# Setup Wizard Web — Design Spec

**Data:** 2026-03-19
**Status:** Aprovado pelo usuário

---

## Objetivo

Transformar a página `/setup` num wizard web guiado de 3 fases que:
1. Detecta automaticamente o que já existe na máquina/projeto
2. Apresenta o que está pronto e o que falta configurar
3. Permite ao usuário aprovar os defaults (one-shot) ou configurar passo a passo

Coexiste com `scripts/setup.mjs` (CLI) — ambos escrevem `aiteam.config.json`.

---

## Arquitetura

### Arquivos novos

| Arquivo | Responsabilidade |
|---------|-----------------|
| `lib/setup-discovery.ts` | Discovery completo: BMAD, Cursor CLI, config existente, valores resolvidos |
| `app/setup/SetupWizard.tsx` | `"use client"` — orquestra as 3 fases, estado, animações |
| `app/actions/setup-save.ts` | Server Action — escreve `aiteam.config.json` + cria `.memory/_project.md` |

### Arquivos modificados

| Arquivo | Mudança |
|---------|---------|
| `app/setup/page.tsx` | Reescrito: roda `setupDiscovery()` server-side, passa resultado para `<SetupWizard>`; remove import de `SetupRefreshButton` |
| `app/setup/SetupRefreshButton.tsx` | Deletado — substituído pelo `router.refresh()` interno do wizard |
| `app/globals.css` | Estilos e animações do wizard |

### Fluxo de dados

```
app/setup/page.tsx (Server Component)
  └─ setupDiscovery()              # detecta tudo server-side
  └─ <SetupWizard data={...} />   # passa snapshot imutável ao cliente

SetupWizard (Client Component)
  ├─ Fase 1: exibe itens detectados com animação de scan
  ├─ Fase 2: formulário editável com valores pré-preenchidos
  │    ├─ [Aplicar tudo]  → saveSetupConfig(data) → router.refresh()
  │    └─ [Passo a passo] → avança para Fase 3
  └─ Fase 3: etapas individuais, uma pergunta por vez

saveSetupConfig (Server Action)
  └─ escreve aiteam.config.json com setupComplete: true
  └─ cria .memory/_project.md se não existir
```

Sem API routes extras, sem SSE, sem processos filho.

---

## `lib/setup-discovery.ts`

### Tipo de retorno

```ts
// BmadModule = "core" | "bmm" | "bmgd" | "bmb" (de lib/types.ts)
// discoverBmad() retorna agents com module: string — setupDiscovery() filtra
// e valida cada string contra o union, descartando módulos desconhecidos.

interface SetupDiscovery {
  // BMAD
  bmadFound: boolean;
  bmadRoot: string;                              // detectado ou default "./"
  agents: { id: string; module: BmadModule }[]; // apenas módulos válidos

  // Cursor CLI
  cursorCliFound: boolean;
  cursorCliPath: string | null;

  // Config existente
  configExists: boolean;
  existingConfig: Partial<AiteamConfig> | null;

  // Valores resolvidos para pré-preencher o formulário
  // Prioridade: existingConfig > detectado > default
  resolved: {
    projectName: string;   // package.json name → default "AITeam"
    user: string;          // os.userInfo().username → default "user"
    language: string;      // existingConfig.language → default "pt-br"
    locations: Record<BmadModule, Location>; // per-módulo
    setupComplete: boolean;
  };
}
```

**Nota sobre tipos:** `discoverBmad()` retorna `agent.module` como `string`. `setupDiscovery()` faz a narrowing: filtra os agentes cujo `module` está na lista `["core","bmm","bmgd","bmb"]` e faz cast para `BmadModule`. Agentes com módulo desconhecido são descartados silenciosamente. O campo `locations` é passado para `saveSetupConfig` como `Record<BmadModule, Location>` — o Server Action faz o merge com `existingConfig.locations` (que é `Record<string, Location>` em `lib/aiteam-config.ts`) e escreve diretamente no arquivo, sem depender do tipo estrito.

### Lógica de resolução de valores

```
projectName: existingConfig.projectName
          ?? package.json["name"]
          ?? "AITeam"

user:        existingConfig.user
          ?? os.userInfo().username
          ?? "user"

language:    existingConfig.language
          ?? "pt-br"

locations:   existingConfig.locations[module]
          ?? DEFAULT_LOCATIONS[module]
          (core→conference, bmm→office, bmgd→kitchen, bmb→workspace)
```

Reutiliza `discoverBmad()` de `lib/bmad/discovery.ts` para BMAD e Cursor CLI.

---

## UI — Três Fases

### Fase 1 — Detecção

**Importante:** todos os dados de detecção são computados server-side em `setupDiscovery()` e passados como props estáticas para `SetupWizard`. Não há fetch client-side nem API route — a Fase 1 é puramente uma **animação CSS de revelação progressiva** dos dados já disponíveis. O efeito de "scan" é cosmético: os itens aparecem com delay escalonado para simular que o sistema está sendo varrido, mas os dados já chegaram completos no HTML.

Cada item da lista aparece com delay escalonado (CSS `animation-delay`):

```
⟳ Escaneando projeto...

  ✓ BMAD encontrado       → .bmad/_cfg/manifest.yaml
  ✓ 6 agentes detectados  → core (1), bmm (3), bmgd (2)
  ⚠ Cursor CLI           → não encontrado
  ✓ Config existente      → aiteam.config.json
  ○ projectName           → AITeam
  ○ Locations             → defaults aplicados

  [Revisar configuração ›]
```

Após todos os itens aparecerem, o botão "Revisar configuração" surge com fade-in.

### Fase 2 — Revisão

Formulário com todos os valores resolvidos pré-preenchidos. Editável. Transição slide-in da direita:

```
╔══════════════════════════════╗
║  Revisar configuração         ║
╠══════════════════════════════╣
║ bmadRoot      [ ./ _______]  ║
║ projectName   [ AITeam ____]  ║
║ user          [ mario _____]  ║
║ language      [ pt-br _____]  ║
║ core →        [ conference ]  ║
║ bmm →         [ office ____]  ║
║ bmgd →        [ kitchen ___]  ║
║ bmb →         [ workspace _]  ║
╠══════════════════════════════╣
║ [⚡ Aplicar tudo]  [Passo a  ║
║                     passo ›] ║
╚══════════════════════════════╝
```

"Aplicar tudo" → Server Action → flash de sucesso → `router.refresh()`.
`router.refresh()` faz o Server Component `app/setup/page.tsx` re-executar. Como `saveSetupConfig` gravou `setupComplete: true`, a guard existente (`if (health.setupComplete) redirect("/")`) cuida do redirect para `/` — o componente wizard não precisa implementar redirect próprio.

"Passo a passo" → avança para Fase 3.

**Estado de erro:** se `saveSetupConfig` retornar `{ ok: false, error }`, o wizard exibe a mensagem de erro inline abaixo dos botões (texto vermelho com ícone `✗`). Os botões ficam habilitados novamente para nova tentativa. Não há toast ou redirect em caso de erro.

**Campo bmadRoot alterado:** se o usuário editar `bmadRoot` no formulário, exibir um aviso visual (`⚠ Alterar bmadRoot pode afetar a contagem de agentes exibida acima`). Não re-executar discovery client-side — o wizard salva o valor digitado e o próximo carregamento de página refletirá a nova detecção.

### Fase 3 — Passo a passo (opcional)

Uma pergunta por vez. Barra de progresso pixelada no topo. Slide entre etapas:

```
[████████░░░░] 3 de 5

  Onde ficam os agentes CORE?
  > [ conference ▼ ]

  [‹ Voltar]   [Próximo ›]
```

Etapas:
1. bmadRoot
2. projectName + user + language
3. Location do módulo `core`
4. Location do módulo `bmm`
5. Locations de `bmgd` e `bmb`

Último step: "Salvar" → Server Action → sucesso → `router.refresh()`.

---

## Animações CSS

| Efeito | Implementação |
|--------|---------------|
| Scanline descendo na fase 1 | `@keyframes scanline` com `steps(1)` pixel-art |
| Items revelando em sequência | `@keyframes fadeSlideIn` + `animation-delay` escalonado (0.1s por item) |
| Checkmark/ícone pulsando ao aparecer | `@keyframes checkPulse` (scale 0→1.2→1) |
| Transição entre fases | `@keyframes slideOut` (fase atual) + `@keyframes slideIn` (próxima) |
| Sucesso one-shot | `@keyframes borderFlash` (borda accent-green piscando) |
| Barra de progresso | `@keyframes progressFill` (width 0→N%) |

Tudo CSS puro. `steps()` usado em efeitos pixel-art. Sem bibliotecas JS de animação.

**`prefers-reduced-motion`:** todas as animações ficam desabilitadas via:
```css
@media (prefers-reduced-motion: reduce) {
  .setup-wizard * {
    animation: none !important;
    transition: none !important;
  }
}
```
Os itens da Fase 1 aparecem instantaneamente (sem delay), as transições entre fases são imediatas, e o botão aparece sem fade. Funcionalidade preservada; apenas o efeito visual é removido.

---

## `app/actions/setup-save.ts`

```ts
"use server"

export async function saveSetupConfig(data: {
  bmadRoot: string;
  projectName: string;
  user: string;
  language: string;
  locations: Record<BmadModule, Location>;
}): Promise<{ ok: boolean; error?: string }>
```

**Comportamento:**
- Lê `aiteam.config.json` existente diretamente via `fs.readFileSync` (não via `loadConfig()`)
- Merge com `data` + `setupComplete: true`
- Escreve `aiteam.config.json` via `fs.writeFileSync` (não via `saveConfig()`)
- Cria `.memory/_project.md` com template básico se arquivo não existir
- Retorna `{ ok: true }` ou `{ ok: false, error: mensagem }`

**Por que não usar `saveConfig()`:** `saveConfig()` foi projetada para uso pelo CLI (`scripts/setup.mjs`) quando o servidor não está rodando. Ela limpa o cache de módulo `_cache` do processo atual, mas em produção (worker pool) esse clear não propaga para outros workers. Para evitar ambiguidade, o Server Action acessa o sistema de arquivos diretamente — o `loadConfig()` nas requests subsequentes (após `router.refresh()`) fará fresh read do arquivo gravado.

---

## O que não muda

- `scripts/setup.mjs` — CLI continua funcionando independentemente
- `lib/health.ts` — health gate do `app/page.tsx` não é alterado
- `lib/aiteam-config.ts` — `loadConfig()` continua sendo usado pelo restante do app; o Server Action acessa o arquivo diretamente (não via `saveConfig()`)
- `lib/bmad/discovery.ts` — `discoverBmad()` reutilizado pelo `setupDiscovery()`

---

## Critérios de sucesso

1. Página `/setup` detecta automaticamente BMAD, Cursor CLI, config existente e agentes ao carregar
2. Usuário consegue aprovar defaults com um clique (one-shot) ou configurar campo a campo
3. Após salvar, `aiteam.config.json` existe com `setupComplete: true` e a página redireciona para `/`
4. CLI `npm run setup` continua funcionando sem alterações
5. Animações não bloqueiam a usabilidade (respeita `prefers-reduced-motion`)
