# Guia do Usuario - AITeam Team Overview

**Versao:** 2.1
**Atualizado:** 2026-03-17
**Publico-alvo:** Usuarios do painel AITeam

---

## 1. Introducao

O **AITeam Team Overview** e um painel visual que permite acompanhar e interagir com agentes de IA em tempo real. Os agentes sao representados como personagens pixel art em um escritorio virtual, com salas compartilhadas e workspaces individuais.

### O que voce pode fazer

- Ver o status e localizacao de todos os 14 agentes do time
- Conversar diretamente com qualquer agente via janela de chat em tempo real
- Ativar o Party Mode para reunioes com todos os agentes simultaneamente
- Filtrar agentes por status (Trabalhando) ou modulo (BMGD / BMM / CORE)
- Acompanhar o progresso do sprint na timeline da barra inferior
- Gerenciar memorias persistentes dos agentes no Memory Vault
- Selecionar o modelo LLM aplicado a todas as interacoes

---

## 2. Interface

### 2.1 Visao Geral do Layout

```
┌──────────────────────────────────────────────────────────────┐
│ AITEAM — BMAD v6.0.0         ♫  ♪  🧠         TIME 04:13 PM │ ← Barra Superior
├──────────────────────────────────────────────────────────────┤
│ MODELO ▼  │  STATUS Todos (14/14) ▼  │  MODULO Todos ▼      │ ← Model Bar + Filtros
├────────────────────────────────────────┬─────────────────────┤
│                                        │                      │
│  ┌─────────────────────────────────┐   │  ┌────────────────┐ │
│  │  JARVIS OFFICE (6)              │   │  │  KITCHEN (2)   │ │
│  │  ⚡ 6 agentes em colaboracao   │   │  │  ☕ Mary e Sally│ │
│  │  [BMad][Builder][Link][Winston] │   │  │  conversando   │ │
│  │  [Amelia][Murat]                │   │  └────────────────┘ │
│  └─────────────────────────────────┘   │                      │
│                                        │  Workspaces Grid:    │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐  │  ┌───┐┌───┐┌───┐    │
│  │ CD │ │ SS │ │ MX │ │ JN │ │ BB │  │  │ WS││ WS││ WS│    │
│  └────┘ └────┘ └────┘ └────┘ └────┘  │  └───┘└───┘└───┘    │
│                                        │                      │
├─────────────────────────────────┬──────┴─────────────────────┤
│ 🎭 🧙 🔧 🏛 🎲 🕹 🎯 📊 ...   │ SPRINT ████████████ 100%  │ ← Barra Inferior
└─────────────────────────────────┴────────────────────────────┘
```

### 2.2 Barra Superior (TopBar)

- **Titulo** "AITEAM — BMAD v6.0.0-alpha.X" no canto esquerdo — versao do sistema
- **Controles de musica** (♫ ♪) — liga/desliga musica ambiente
- **Botao Memory Vault** (🧠) — abre o painel de gerenciamento de memorias
- **Relogio** — horario local em tempo real no canto direito

### 2.3 Barra de Modelos e Filtros (Model Bar)

Logo abaixo da barra superior, ha tres controles de filtragem:

| Controle | Funcao | Opcoes |
|----------|--------|--------|
| **MODELO** | Seleciona o modelo LLM para todas as interacoes | Padrao (Cursor), Claude Sonnet, etc. |
| **STATUS** | Filtra agentes por atividade — mostra contagem em tempo real | Todos (N/N) / Trabalhando |
| **MODULO** | Filtra agentes por area de atuacao | Todos / BMGD / BMM / CORE |

> Os filtros afetam apenas a visibilidade dos agentes na tela. Agentes filtrados continuam rodando normalmente.

### 2.4 Area Central (Main Content)

A area central exibe as salas e workspaces onde os agentes estao localizados:

**Salas compartilhadas:**
- **Jarvis Office** — sala principal de trabalho colaborativo. Exibe o numero de agentes presentes e um status de atividade (ex: "6 agentes em sessao colaborativa")
- **Kitchen** — area de pausa. Agentes aqui exibem uma mensagem de contexto (ex: "Mary e Sally estao conversando")

**Workspaces individuais** (grid de celulas):
- Cada celula representa o espaco de trabalho de um agente
- Exibe o nome do agente e o modulo (BMGD / BMM / CORE)
- O modulo e indicado por cor: vermelho = BMGD, azul = BMM, verde = CORE
- Clique na celula para abrir uma conversa com o agente

### 2.5 Barra Inferior (BottomBar)

- **Avatares compactos** de todos os agentes — clicaveis para abrir chat
- **Timeline do sprint** — marcadores individuais por story concluida, com porcentagem de progresso
- **Contador de sprint** — formato N/N (ex: 14/14) e percentual

---

## 3. Interagindo com Agentes

### 3.1 Abrir Conversa (Click Simples)

1. **Clique** em qualquer agente (na sala, no workspace ou na barra inferior)
2. Uma janela de conversa abre automaticamente com o historico anterior
3. **Digite** sua mensagem no campo "Responder..."
4. **Pressione Enter** ou clique no botao ▶ para enviar

### 3.2 Selecao Multipla (Ctrl+Click)

1. **Segure Ctrl** e clique em varios agentes
2. Um popup de comando aparece
3. Digite o comando que sera enviado a **todos** os agentes selecionados simultaneamente
4. Cada agente responde individualmente em sua propria janela de chat

### 3.3 Durante a Resposta

Enquanto o agente processa sua mensagem:

1. **Bolha de pensamento** (💭) aparece sobre o avatar do agente
2. **Texto de pensamento** aparece na janela — o que o LLM esta considerando
3. **Streaming** da resposta comeca — o texto aparece em tempo real, palavra por palavra
4. **Timer** mostra quanto tempo se passou desde o envio

### 3.4 Janela de Conversa

| Elemento | Descricao |
|----------|-----------|
| **Cabecalho** | Nome do agente + botao fechar (✕) |
| **Historico** | Mensagens do usuario (direita) e do agente (esquerda) com Markdown renderizado |
| **Campo de texto** | Input "Responder..." para novas mensagens |
| **Botao Stop** | Cancela o processamento em andamento |
| **Handles** | Cantos e bordas para redimensionar a janela |

### 3.5 Gerenciamento de Janelas

| Acao | Como |
|------|------|
| **Fechar** | Clique em ✕ — historico preservado, memoria salva |
| **Reabrir** | Clique novamente no agente para ver o historico |
| **Trazer para frente** | Clique na janela ou no agente |
| **Redimensionar** | Arraste bordas ou cantos da janela |
| **Selecionar texto** | Click e arraste dentro da conversa |

> **Importante:** Ao fechar uma janela pelo botao ✕, o sistema dispara o ciclo de memoria: salva um checkpoint e enfileira a conversa para extracao automatica de memorias via LLM.

---

## 4. Workflows

### 4.1 Party Mode

O Party Mode reune todos os 14 agentes na mesma sessao de chat para brainstorming colaborativo.

**Para ativar:**
1. Abra uma conversa com o **BMad Master**
2. Envie: `party mode` (ou `*party-mode`, ou `4`)

**Resultado:**
- Todos os agentes se movem para a Conference Room visualmente
- O agente lista todos os 14 participantes
- Voce pode fazer perguntas e varios agentes respondem em sequencia

**Para desativar:**
- Envie: `exit party mode` (ou `*exit`, ou `5`)

### 4.2 Outros Workflows

Os agentes suportam os principais workflows do BMAD Method:

| Workflow | Agente Principal | Descricao |
|----------|-----------------|-----------|
| Product Brief | Mary (Analyst) | Criacao do brief do produto |
| PRD | John (PM) | Requisitos detalhados do produto |
| Architecture | Winston (Architect) | Definicao de arquitetura tecnica |
| Sprint Planning | Bob (Scrum Master) | Planejamento e estimativa do sprint |
| Dev Story | Amelia (Developer) | Implementacao de stories |
| Code Review | Bob (Scrum Master) | Revisao de codigo |
| Document Project | paige (Tech Writer) | Documentacao tecnica |
| Game Design | Samus Shepard (Game Designer) | GDD e design de jogo |

---

## 5. Memory Vault

O Memory Vault e o painel central de gerenciamento de memorias dos agentes. Abra-o clicando no icone **🧠** na barra superior.

### 5.1 Navegacao

- **Lista de agentes** (painel esquerdo, secao AGENTS): selecione qual agente visualizar
- **Categorias** (painel esquerdo, secao CATEGORIES): cada categoria exibe o numero de entradas
  - **decisions** — decisoes tecnicas ou de projeto
  - **lessons** — bugs corrigidos, insights, aprendizados
  - **tasks** — itens de acao em formato de checklist
  - **projects** — contexto e objetivos do projeto
  - **handoffs** — resumos de sessoes anteriores
- **Campo de busca** (topo): busca BM25 em tempo real dentro do vault do agente selecionado
- **Painel direito**: entradas da categoria selecionada com data, tags e conteudo

### 5.2 Criando Entradas Manualmente

1. Selecione o agente e a categoria
2. Clique em **+ Nova entrada**
3. Digite o conteudo (suporta Markdown e tags `#palavra`)
4. Salve — a entrada sera injetada na proxima sessao desse agente

### 5.3 O badge 🤖 llm

Entradas extraidas automaticamente pelo LLM aparecem com badge **🤖 llm** por 10 minutos:

- **Revise** o conteudo extraido enquanto o badge estiver visivel
- **Vete** entradas incorretas clicando em **✕** — elas sao removidas antes de serem injetadas
- Apos 10 minutos, o badge desaparece e a entrada vira uma memoria permanente

### 5.4 Como a memoria e injetada

Ao iniciar uma nova conversa com um agente, o sistema automaticamente:
1. Busca decisoes e licoes relevantes ao que voce esta pedindo (busca BM25)
2. Inclui o resumo da ultima sessao (handoff)
3. Lista todas as tarefas abertas (`[ ]`) do agente
4. Adiciona o contexto global do projeto (`_project.md`)

Tudo isso acontece silenciosamente — o agente recebe o contexto sem que voce precise fazer nada.

---

## 6. Indicadores Visuais

### 6.1 Status dos Agentes

| Indicador | Significado |
|-----------|-------------|
| Borda colorida no workspace | Verde = CORE, Azul = BMM, Vermelho = BMGD |
| Texto de status na sala | "Orquestrando workflows", "Deep coding", etc. |
| 💭 Bolha de pensamento | Agente processando comando |
| Contador na sala | Numero de agentes presentes (ex: "JARVIS OFFICE (6)") |

### 6.2 Sprint Timeline

A barra inferior exibe uma timeline granular do sprint:

- **⚑** — marcador de inicio do sprint
- **✦** — story concluida (cada marcador = uma story)
- **⚔** — marcador de sprint atual
- **👾 / 💀** — marcador de sprint review
- **N/N** — total de stories concluidas / total planejadas
- **100%** — porcentagem de conclusao

### 6.3 Salas e Localizacao

| Local | Quando os agentes estao la |
|-------|---------------------------|
| Jarvis Office | Estado padrao de trabalho ativo |
| Kitchen | Agentes em pausa ou tarefas leves |
| Workspace individual | Agentes em trabalho individual focado |
| Conference Room (Party Mode) | Durante sessao colaborativa ativa |

---

## 7. Atalhos e Dicas

| Acao | Como |
|------|------|
| Abrir conversa | Click no agente |
| Selecionar multiplos | Ctrl + Click |
| Fechar conversa | Click no ✕ (historico e memoria preservados) |
| Reabrir conversa | Click no agente novamente |
| Trazer janela para frente | Click na janela ou no agente |
| Parar processamento | Click no botao Stop (■) |
| Redimensionar janela | Arrastar bordas/cantos |
| Selecionar texto | Click e arraste dentro da conversa |
| Enviar mensagem | Enter no campo de texto |
| Ativar Party Mode | Enviar "party mode" ao BMad Master |
| Desativar Party Mode | Enviar "exit party mode" ao BMad Master |
| Abrir Memory Vault | Clicar em 🧠 na barra superior |
| Trocar modelo LLM | Clicar em MODELO na barra de filtros |
| Filtrar por status | Clicar em STATUS na barra de filtros |
| Filtrar por modulo | Clicar em MODULO na barra de filtros |

---

## 8. FAQ

**Por que o agente demora para responder?**
Respostas complexas podem levar de 10s a 2min dependendo da tarefa e do modelo. O timer na janela mostra o tempo decorrido. Use o botao Stop se quiser cancelar.

**Posso conversar com varios agentes ao mesmo tempo?**
Sim! Cada agente tem sua propria janela de conversa. Use Ctrl+Click para enviar o mesmo comando a varios agentes simultaneamente.

**O que acontece quando fecho a janela de chat?**
O sistema dispara automaticamente o ciclo de memoria: salva o checkpoint final da conversa e enfileira para extracao via LLM. Nas proximas horas, as memorias extraidas aparecerm no Memory Vault com badge 🤖 llm.

**Os agentes se lembram de conversas anteriores?**
Sim. O sistema injeta automaticamente o resumo da ultima sessao (handoff), decisoes e licoes relevantes, e tarefas abertas no inicio de cada nova conversa.

**O Memory Vault ficou com memorias erradas — o que faço?**
Abra o Memory Vault (🧠), encontre a entrada incorreta e clique em **deletar**. Se a entrada foi criada pelo LLM ha menos de 10 minutos, o badge 🤖 llm estara visivel e voce pode usar o botao **✕** para vetala.

**Como trocar o modelo LLM?**
Clique no controle **MODELO** na barra de filtros. A selecao se aplica a todas as interacoes com agentes a partir daquele momento.

**Posso mover a janela de conversa?**
A janela e posicionada automaticamente, mas voce pode redimensiona-la arrastando as bordas ou cantos.

**O que e o `_project.md`?**
E um arquivo de contexto compartilhado entre todos os agentes. Voce pode edita-lo diretamente no Memory Vault (aparece como agente especial "project"). Informacoes que qualquer agente precisa saber devem ficar aqui — stack tecnologico, convencoes, objetivos da sprint.

**O filtro de Status nao esta funcionando — exibe 0/0?**
O painel pode estar carregando os dados. Aguarde alguns segundos — o sistema faz polling a cada 8 segundos. Se persistir, recarregue a pagina.
