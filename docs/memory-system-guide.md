# Guia do Sistema de Memória — AITeam

**Para:** Usuários do dashboard AITeam
**Atualizado:** 2026-03-17

---

## O que é o sistema de memória?

Por padrão, cada vez que você abre uma conversa com um agente, ele começa do zero — sem lembrar nada do que foi discutido antes. O sistema de memória resolve isso.

Ele registra automaticamente o que acontece em cada sessão e injeta esse contexto de volta no agente na próxima vez que você conversar com ele. O resultado: o agente lembra de decisões passadas, de tarefas abertas, de problemas que já foram resolvidos — sem você precisar explicar tudo de novo.

---

## O que o agente lembra?

Cada agente tem seu próprio vault de memória, organizado em cinco categorias:

| Categoria | O que guarda | Exemplos |
|-----------|-------------|---------|
| **Decisões** | Escolhas técnicas ou de projeto que foram tomadas | "Decidimos usar SSE em vez de WebSockets", "Padrão de nomenclatura: kebab-case para IDs de agente" |
| **Lições** | Bugs corrigidos, problemas resolvidos, insights descobertos | "O timeout do spawn() não funciona no Windows — usar setTimeout manual", "A tag #llm-extracted deve ficar embutida no texto para sobreviver a updateEntry()" |
| **Handoffs** | Resumo do que foi feito na última sessão e o que vem a seguir | "Implementamos o endpoint /sleep e o componente de badge. Próximo: testes de integração do script de batch" |
| **Tarefas** | Itens abertos no formato de checklist | "- [ ] Revisar handoffs após sessões críticas", "- [x] Migrar fluxo de handoff para POST /api/memory/sleep" |
| **Projeto** | Contexto geral — stack, arquitetura, objetivos | "Next.js 15 App Router, sem Tailwind, VT323 pixel font, Cursor Agent CLI obrigatório" |

Além do vault individual de cada agente, existe um arquivo `_project.md` compartilhado, injetado em todos os agentes. É o lugar certo para informações que qualquer agente precisa saber.

---

## Como a memória é populada?

Existem três formas:

### 1. Automaticamente ao fechar uma sessão

Quando você fecha a janela de chat de um agente (botão **×**), o sistema:

1. Salva um checkpoint da conversa
2. Coloca a sessão na fila para extração via LLM (arquivo `.memory/.vault/pending/{agentId}.json`)

O agente Cursor CLI então analisa a conversa e extrai automaticamente decisões, lições, tarefas abertas e um resumo (handoff). Essas entradas aparecem no vault com o badge **🤖 llm**.

> **Importante:** Apenas o fechamento via botão **×** dispara o ciclo completo. Fechar a aba ou o navegador não garante a extração automática.

### 2. Manualmente pelo Memory Vault

Clique no ícone **🧠** na barra superior para abrir o Memory Vault. De lá você pode:
- Ver todas as memórias de cada agente por categoria
- Criar novas entradas manualmente
- Editar ou deletar entradas existentes
- Buscar por texto livre (busca semântica BM25)

### 3. Via script para conversas históricas

Para processar conversas antigas que ainda não foram extraídas:
```bash
node scripts/extract-memories.mjs --all
```
Requer o servidor rodando em `localhost:3000`. Veja a seção **Script de Extração em Lote** para detalhes.

---

## Ciclo de vida de uma sessão

Entender o ciclo completo ajuda a saber o que o agente vai lembrar — e o que pode se perder.

```
Abrir chat
    │
    ├─ [auto-save 30s] → checkpoint salvo em .memory/conversations/{agentId}-{chatId}.json
    │
    ├─ [fechamento via ×]
    │       │
    │       ├─ 1. Checkpoint final salvo (sendBeacon)
    │       ├─ 2. POST /api/memory/sleep → cria .memory/.vault/pending/{agentId}.json
    │       └─ 3. LLM extrai memórias → entradas criadas no vault com #llm-extracted
    │
    └─ [próxima sessão]
            │
            └─ Injeção de contexto automática (ver seção abaixo)
```

**O checkpoint automático a cada 30s** protege o conteúdo da conversa. Mesmo que a janela feche de forma inesperada, o histórico fica preservado em disco.

---

## Como o contexto é injetado na próxima sessão

Este é o mecanismo central do sistema: o que exatamente o agente recebe quando você inicia uma nova conversa.

### O que é injetado

1. **Handoff da última sessão** — o resumo mais recente, sempre incluído
2. **Decisões e lições relevantes** — selecionadas por busca semântica (BM25) baseada no que você está pedindo
3. **Todas as tarefas abertas** — itens com `[ ]` não marcados como concluídos
4. **Contexto do projeto** — conteúdo completo de `_project.md`

### Como a relevância é calculada

O sistema usa **BM25** (algoritmo de busca textual) para selecionar as entradas mais relevantes. BM25 compara o texto da sua mensagem com o conteúdo das memórias armazenadas e retorna as mais similares.

Na prática: se você pede "revise o fluxo de autenticação", o sistema vai injetar decisões e lições que mencionam autenticação, sessão, tokens — e não memórias sobre CSS ou deploy.

### Budget de tokens

O contexto injetado tem um limite de **2.000 tokens**. Se as memórias selecionadas ultrapassarem esse limite, o sistema prioriza na seguinte ordem:

1. Handoff (sempre incluído, tem prioridade máxima)
2. Tarefas abertas (sempre incluídas)
3. Decisões relevantes (cortadas se necessário)
4. Lições relevantes (cortadas se necessário)
5. Contexto do projeto (incluído por último)

Se o `_project.md` for muito longo, ele pode ser truncado. Por isso, mantenha esse arquivo conciso e relevante.

### O que isso significa na prática

O agente não lembra de tudo — ele lembra do que é **mais relevante para a conversa atual**. Para assuntos específicos que você quer garantir que sejam lembrados, use a categoria correta no vault (ex: decisões importantes em "Decisões", não em "Projeto").

---

## O arquivo `_project.md` — memória compartilhada

O arquivo `.memory/_project.md` é especial: ele é injetado em **todos os agentes**, em todas as sessões.

### Quando usar

Use `_project.md` para informações que **qualquer agente precisa saber sem precisar perguntar**:
- Stack tecnológico do projeto
- Convenções de código adotadas pelo time
- Objetivos da sprint atual
- Decisões arquiteturais que afetam todos
- Restrições do ambiente (ex: "deploys só às sextas-feiras")

### O que não colocar

- Informações específicas de um agente — use o vault individual
- Tarefas — use a categoria "Tarefas" no vault de cada agente
- Histórico de conversas — isso fica nos checkpoints

### Exemplo de `_project.md` bem escrito

```markdown
# Projeto AITeam

**Stack:** Next.js 15 App Router, React 19, TypeScript, sem Tailwind
**Fonte:** VT323 (pixel art), estilos em app/globals.css
**Runtime obrigatório:** Cursor Agent CLI (Windows, %LOCALAPPDATA%\cursor-agent\)

## Convenções
- IDs de agente: kebab-case (bmad-master, game-designer)
- API routes: REST para CRUD, SSE para streaming
- Testes: Vitest com MEMORY_DIR_OVERRIDE para isolamento de FS

## Sprint atual
- Foco: sistema de memória auto-extract v2.1
- Não mergear para main sem code review
```

---

## O badge 🤖 llm — janela de veto

Entradas extraídas automaticamente pelo LLM aparecem marcadas com **🤖 llm** nos primeiros 10 minutos após a criação. Durante esse período você pode:

- **Revisar** o que foi extraído
- **Descartar** entradas incorretas clicando no botão **✕**

Após 10 minutos, a entrada vira uma memória normal e o badge desaparece.

**Por que 10 minutos?** O LLM faz um bom trabalho de resumo, mas pode errar em conversas longas ou ambíguas. A janela de veto garante que você possa corrigir antes que a memória incorreta seja injetada na próxima sessão.

---

## Tags — como funcionam

Cada entrada no vault pode ter **tags** associadas. As tags:

- São extraídas automaticamente do texto (palavras precedidas de `#`)
- Aparecem junto à entrada no Memory Vault
- **Afetam a busca BM25**: uma memória tagueada com `#auth` vai aparecer em buscas relacionadas a autenticação mesmo que o texto principal não mencione explicitamente

### A tag `#llm-extracted`

Esta tag é especial: ela marca entradas criadas automaticamente pelo LLM. Ela fica **embutida no texto da entrada** (não é um campo separado) para garantir que sobreviva a edições via `updateEntry()`.

Se você editar uma entrada LLM e remover a tag `#llm-extracted`, a entrada será tratada como manual a partir daí — sem badge, sem janela de veto.

---

## Memory Vault — interface visual

O Memory Vault (ícone 🧠 na barra superior) é a interface principal para gerenciar memórias.

### Navegação

- **Seletor de agente** (topo): escolha qual agente visualizar. O `_project.md` compartilhado aparece como um agente especial.
- **Abas de categoria**: Decisões / Lições / Handoffs / Tarefas / Projeto
- **Campo de busca**: busca BM25 em tempo real dentro do vault do agente selecionado

### Criando entradas manualmente

1. Selecione o agente
2. Selecione a categoria
3. Clique em **+ Nova entrada**
4. Digite o conteúdo (suporta markdown)
5. Salve

Entradas manuais não têm badge 🤖 e não têm janela de veto — são permanentes até você deletar.

### Editando entradas

Clique no ícone de lápis ao lado da entrada. O conteúdo fica editável inline. Salve com Enter ou clique no ícone de check.

> **Atenção:** Editar uma entrada LLM preserva a tag `#llm-extracted` no texto — ela não é removida automaticamente.

### Deletando entradas

Clique no **×** ao lado da entrada. Entradas deletadas não podem ser recuperadas.

---

## Script de extração em lote

Para processar conversas históricas que ainda não passaram pelo LLM:

```bash
# Processar todos os agentes com conversas pendentes
node scripts/extract-memories.mjs --all

# Processar apenas um agente específico
node scripts/extract-memories.mjs --agent bmad-master

# Visualizar o que seria processado sem de fato extrair
node scripts/extract-memories.mjs --all --dry-run
```

### Como o script funciona

1. Lê os arquivos de checkpoint em `.memory/conversations/`
2. Agrupa mensagens em sessões (pausa de mais de 15 minutos = nova sessão)
3. Consulta um registro de deduplicação (`.memory/.vault/extracted-sessions.json`) para não processar a mesma sessão duas vezes
4. Para cada sessão nova, chama `POST /api/memory/extract` com o agentId
5. O servidor spawna o Cursor Agent CLI com o transcript da conversa
6. Resultado: entradas criadas no vault com badge 🤖 llm

**Requer:** servidor rodando em `localhost:3000` com Cursor Agent CLI disponível.

---

## Estudos de caso

### Caso 1: Bug corrigido ontem, esquecido hoje

**Situação:** Você passou uma hora na sexta-feira descobrindo que o `spawn()` do Node.js não dispara o evento `close` com código de saída confiável no Windows quando o processo é morto por timeout. Corrigiu usando um booleano `timedOut` + `setTimeout` manual + `proc.kill()`. Na segunda-feira, um colega ou você mesmo abre uma nova sessão e não lembra mais por que o código está escrito daquele jeito "estranho".

**Com o sistema de memória:**
- Ao fechar a sessão de sexta, o LLM extrai automaticamente: `"O evento 'close' do spawn() no Windows não reporta código de saída confiável quando o processo é terminado via timeout. Solução: usar setTimeout manual + boolean timedOut + proc.kill() em vez da opção timeout do spawn."`
- Na segunda, ao abrir nova sessão sobre o mesmo código, essa lição é injetada
- O agente entende imediatamente o contexto sem você precisar explicar novamente

---

### Caso 2: Decisão de arquitetura esquecida

**Situação:** Três semanas atrás, o time decidiu não usar WebSockets e adotar SSE (Server-Sent Events) para streaming, porque o ambiente de deploy não suporta conexões bidirecionais persistentes. Hoje um novo desenvolvedor propõe usar WebSockets para uma nova feature.

**Com o sistema de memória:**
- A decisão foi registrada em "Decisões" do agente bmad-master: `"Adotar SSE (Server-Sent Events) em vez de WebSockets — ambiente de deploy não suporta conexões bidirecionais persistentes."`
- Ao iniciar uma sessão sobre a nova feature, o agente recebe essa decisão como contexto
- O agente proativamente menciona a restrição antes que o desenvolvedor vá longe demais no caminho errado

---

### Caso 3: Tarefas que atravessam múltiplas sessões

**Situação:** Você está implementando um sistema grande que vai durar várias semanas. Cada sessão faz progresso parcial, mas é difícil lembrar onde parou.

**Com o sistema de memória:**
- Cada sessão encerrada gera um handoff: `"Implementamos enqueuePending() e parseExtractedJson(). Próximo: processPending() e os testes de integração do script batch."`
- Tarefas abertas ficam visíveis: `"- [ ] Implementar processPending() com retry em falha de CLI"`, `"- [ ] Adicionar flag --dry-run ao script de batch"`
- Ao abrir a próxima sessão, o agente sabe exatamente onde parou e o que falta
- Ao concluir uma tarefa, marque como `[x]` — ela para de aparecer nas próximas sessões

---

### Caso 4: Contexto de projeto para um agente novo

**Situação:** Você precisa conversar com o agente `game-designer` pela primeira vez sobre o projeto. Ele não sabe nada sobre a stack ou convenções.

**Com o sistema de memória:**
- O `_project.md` contém stack, convenções, restrições do projeto
- É injetado automaticamente em toda primeira sessão com qualquer agente
- O agente entende imediatamente que está num dashboard Next.js sem Tailwind, com Cursor Agent CLI, e que IDs de agente usam kebab-case
- Você não precisa explicar o ambiente em cada nova conversa

---

### Caso 5: Investigando uma regressão com histórico de lições

**Situação:** O build começou a falhar após um merge. Você abre uma sessão para investigar.

**Com o sistema de memória:**
- Você pergunta: "por que o build está falhando depois do merge de ontem?"
- O sistema busca memórias relevantes via BM25 e encontra: `"Módulos que importam de lib/memory/session.ts não podem importar de lib/bmad/ — causa dependência circular. Mover lógica de orquestração para a camada de API (app/api/)."`
- O agente já recebe essa lição no contexto e imediatamente verifica se o merge introduziu um import circular
- O que seria uma hora de debug se resolve em minutos

---

### Caso 6: Onboarding de um colega

**Situação:** Um novo desenvolvedor entra no projeto e precisa entender o sistema de memória, as decisões já tomadas e as convenções adotadas.

**Com o sistema de memória:**
- O `_project.md` já contém a visão geral do projeto
- As decisões registradas no vault do `bmad-master` cobrem escolhas arquiteturais
- As lições registradas cobrem armadilhas conhecidas
- O novo dev conversa com o `bmad-master` e recebe todo esse contexto automaticamente na primeira sessão
- Em vez de semanas para absorver o contexto, o processo leva horas

---

## Boas práticas por categoria

### Decisões
- **Seja específico:** "Decidimos usar SSE" é vago. Melhor: "Adotar SSE em vez de WebSockets — ambiente de deploy não suporta conexões bidirecionais persistentes."
- **Inclua o motivo:** Uma decisão sem contexto é difícil de revisitar. Sempre explique o porquê.
- **Uma decisão por entrada:** Não agrupe múltiplas decisões em uma entrada — dificulta a busca.

### Lições
- **Foco no problema, não na solução:** Comece com o sintoma: "O spawn() no Windows não reporta código de saída confiável quando o processo é matado via timeout." Depois a solução.
- **Inclua onde ocorre:** "No Windows", "em ambiente de produção", "quando o arquivo de configuração está ausente" — contexto de quando a lição se aplica.
- **Lições são anti-patterns:** Se você encontrou uma solução ruim, registre também como lição para não repetir.

### Handoffs
- **Um handoff por sessão:** O LLM gera automaticamente. Só crie manualmente se a sessão foi muito longa ou fragmentada.
- **Inclua o próximo passo:** "Implementamos X. Próximo: Y." é mais útil que só "Implementamos X."
- **Revise sessões críticas:** O LLM resume bem, mas para decisões importantes, leia o handoff gerado antes de fechar.

### Tarefas
- **Use o formato padrão:** `- [ ] descrição da tarefa` (não concluída) / `- [x] descrição` (concluída)
- **Marque quando concluir:** Tarefas com `[ ]` aparecem em todas as sessões futuras. Se ficou irrelevante, delete ou marque como `[x]`.
- **Uma ação por tarefa:** "Implementar X e Y e testar Z" deve ser três tarefas separadas.

### Projeto
- **Informações estáveis:** A categoria Projeto é para contexto que muda raramente. Mudanças frequentes aqui são sinal de que a informação deveria estar em outra categoria.
- **Não duplique o `_project.md`:** Se algo é relevante para todos os agentes, coloque em `_project.md`. Se é específico a um agente, use a categoria Projeto do vault desse agente.

---

## Guia de solução de problemas

### O agente não está lembrando de algo importante

**Causa provável:** A memória não foi criada, ou não é relevante o suficiente para aparecer na busca.

**O que fazer:**
1. Abra o Memory Vault (🧠)
2. Verifique se a memória existe na categoria correta
3. Se não existe: crie manualmente
4. Se existe mas o agente não está usando: a memória pode estar concorrendo com muitas outras. Reformule o texto para incluir palavras-chave mais específicas ao contexto em que você espera que ela seja injetada.

---

### A extração automática não aconteceu

**Causa provável:** A sessão foi encerrada de forma inesperada (não pelo botão ×).

**O que fazer:**
```bash
node scripts/extract-memories.mjs --agent <agentId>
```
Isso processa manualmente o checkpoint mais recente.

---

### O agente está recebendo informações desatualizadas

**Causa provável:** Uma memória antiga ainda está no vault com informação incorreta.

**O que fazer:**
1. Abra o Memory Vault
2. Busque o termo desatualizado
3. Edite ou delete a entrada antiga
4. Crie uma nova entrada com a informação correta

---

### O vault de um agente está muito pesado (muitas entradas antigas)

**Causa provável:** Muitas sessões extraídas sem limpeza. O sistema não remove memórias antigas automaticamente.

**O que fazer:**
1. Abra o Memory Vault e revise as entradas mais antigas
2. Delete handoffs antigos — eles são úteis apenas para continuidade, não como referência permanente
3. Consolide lições similares em uma entrada mais abrangente
4. Tarefas concluídas (`[x]`) podem ser deletadas — já não são injetadas, mas poluem a visualização

---

### O `_project.md` está sendo truncado

**Causa provável:** O arquivo ficou muito longo e ultrapassa o budget de tokens do contexto injetado.

**O que fazer:**
1. Revise o `_project.md` e remova informações que não são relevantes para todos os agentes
2. Mova contexto específico de agente para o vault desse agente
3. Mantenha o arquivo em menos de 500 palavras

---

## O que NÃO é armazenado automaticamente

- **Arquivos e imagens** enviados na conversa
- **Conversas encerradas sem o botão ×** — fechar a aba ou o navegador ativa o `sendBeacon` (salva o checkpoint), mas não chama `/api/memory/sleep`, então a extração LLM não é disparada automaticamente
- **Conversas muito curtas** — menos de 4 mensagens não são processadas pelo script de extração
- **Conteúdo de chamadas de ferramentas** — se o agente usou uma ferramenta, o resultado da ferramenta não é extraído como memória, apenas o que o agente discutiu sobre ele

---

## Perguntas frequentes

**O agente não está lembrando de algo importante — o que faço?**
Abra o Memory Vault (🧠), vá à categoria correta e adicione a entrada manualmente. Ela será injetada na próxima sessão.

**Posso apagar tudo e começar do zero?**
Sim — delete as entradas pelo Memory Vault. O `_project.md` pode ser editado diretamente em texto. Os checkpoints de conversas ficam em `.memory/conversations/` e podem ser deletados manualmente.

**As memórias de um agente afetam outros agentes?**
Não diretamente. Cada agente tem seu vault isolado. A única memória compartilhada é o `_project.md`.

**Como sei o que o agente vai receber na próxima sessão?**
O agente recebe: último handoff + decisões/lições relevantes ao seu comando + todas as tarefas abertas + conteúdo do `_project.md`. Você pode ver essas entradas no Memory Vault antes de iniciar a conversa.

**Posso confiar 100% no que o LLM extrai?**
Não cegamente. O LLM faz um bom trabalho em geral, mas pode errar em conversas longas, ambíguas ou com muitos assuntos paralelos. Use a janela de veto de 10 minutos para revisar extrações importantes.

**Quanto tempo dura a extração automática após fechar o chat?**
A extração é assíncrona e pode levar de alguns segundos a 30 segundos, dependendo do tamanho da conversa e da velocidade do Cursor Agent CLI. As entradas aparecem no vault assim que a extração termina.

**O que acontece se o Cursor Agent CLI não estiver disponível durante a extração?**
O arquivo pending fica preservado em `.memory/.vault/pending/{agentId}.json`. Quando você executar o script de extração manual (`scripts/extract-memories.mjs`), ele tentará processar o pending novamente.
