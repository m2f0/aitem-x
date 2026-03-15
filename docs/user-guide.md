# Guia do Usuario - AITeam Team Overview

**Versao:** 1.0  
**Data:** 2026-03-15  
**Publico-alvo:** Usuarios do painel AITeam

---

## 1. Introducao

O **AITeam Team Overview** e um painel visual que permite acompanhar e interagir com agentes de IA em tempo real. Os agentes sao representados como personagens pixel art em um escritorio virtual, com salas compartilhadas e workspaces individuais.

### O que voce pode fazer

- Ver o status de todos os agentes do time
- Conversar diretamente com qualquer agente
- Ativar workflows como Party Mode (reuniao geral)
- Acompanhar metricas de uso (mensagens, tokens)
- Manter historico de conversas entre sessoes

---

## 2. Interface

### 2.1 Visao Geral do Layout

```
┌──────────────────────────────────────────────────────────┐
│ TEAM OVERVIEW v1.0                           12:30 PM    │ ← Barra Superior
├──────────────┬───────────────────────────────────────────┤
│              │                                           │
│  TEAM STATUS │  ┌─────────────────────────────────┐     │
│  OVERVIEW    │  │       CONFERENCE ROOM            │     │
│              │  │  🧙  👩‍💼  🏗  👨‍💻  ...            │     │
│  [ALL]       │  └─────────────────────────────────┘     │
│  [WORKING]   │                                           │
│              │  ┌──────────┐ ┌──────────┐               │
│  🧙 BMad     │  │  OFFICE  │ │ KITCHEN  │               │
│  👩‍💼 Analyst  │  │  🤖 🏗  │ │  🎨 📊  │               │
│  🏗 Architect│  └──────────┘ └──────────┘               │
│  👨‍💻 Dev      │                                           │
│  📋 PM       │  ┌────┐ ┌────┐ ┌────┐ ┌────┐            │
│  🔄 SM       │  │ WS │ │ WS │ │ WS │ │ WS │ ← Grid    │
│  ...         │  └────┘ └────┘ └────┘ └────┘            │
│              │                                           │
├──────────────┴───────────────────────────────────────────┤
│ 🧙 👩‍💼 🏗 👨‍💻 📋 🔄 🎨 📝          ████████░░ 75%      │ ← Barra Inferior
└──────────────────────────────────────────────────────────┘
```

### 2.2 Barra Superior

- **Titulo:** "TEAM OVERVIEW v1.0" no canto esquerdo
- **Relogio:** Horario em tempo real no canto direito

### 2.3 Barra Lateral (Sidebar)

- **Lista de agentes** com avatar, nome e status
- **Filtros:**
  - **ALL** - mostra todos os agentes
  - **WORKING** - mostra apenas agentes em atividade
- **Contador:** "X/Y" indicando quantos agentes estao visiveis vs total
- **Filtro por modulo:** CORE, BMB, BMGD, BMM

### 2.4 Area Central

- **Conference Room** - sala de reunioes onde agentes se reunem durante workflows
- **Jarvis Office** - escritorio do Jarvis
- **Kitchen** - area de descanso
- **Grid de Workspaces** - espaco individual de cada agente

### 2.5 Barra Inferior

- Avatares compactos de todos os agentes
- Barra de progresso do sprint atual

---

## 3. Interagindo com Agentes

### 3.1 Abrir Conversa (Click Simples)

1. **Clique** em qualquer agente (na sala, no workspace ou na sidebar)
2. Uma janela de conversa abre automaticamente
3. **Digite** sua mensagem no campo de texto
4. **Pressione Enter** ou clique no botao de enviar

### 3.2 Selecao Multipla (Ctrl+Click)

1. **Segure Ctrl** e clique em varios agentes
2. Um popup de comando aparece
3. Digite o comando que sera enviado a **todos** os agentes selecionados
4. Cada agente responde individualmente em sua propria janela

### 3.3 Durante a Resposta

Enquanto o agente processa sua mensagem:

1. **Bolha de pensamento** (💭) aparece sobre o avatar do agente
2. **Texto de pensamento** aparece na janela (o que o LLM esta considerando)
3. **Streaming** da resposta comeca - o texto aparece em tempo real
4. **Timer** mostra quanto tempo se passou desde o envio

### 3.4 Janelas de Conversa

Cada janela de conversa tem:

| Elemento | Descricao |
|----------|-----------|
| **Cabecalho** | Nome do agente + botao fechar (X) |
| **Historico** | Mensagens do usuario (alinhadas a direita) e do agente (alinhadas a esquerda) |
| **Campo de resposta** | Input de texto para enviar novas mensagens |
| **Botao Stop** | Cancela o processamento em andamento |
| **Handles de redimensionamento** | Cantos e bordas para redimensionar a janela |

### 3.5 Gerenciamento de Janelas

- **Fechar:** Clique no X - a conversa e preservada e pode ser reaberta
- **Reabrir:** Clique novamente no agente para ver o historico
- **Trazer para frente:** Clique na janela ou no agente para trazer ao primeiro plano
- **Redimensionar:** Arraste as bordas ou cantos da janela
- **Selecionar texto:** Selecione e copie texto normalmente dentro da conversa

---

## 4. Workflows

### 4.1 Party Mode

O Party Mode reune todos os agentes na Conference Room para brainstorming colaborativo.

**Para ativar:**
1. Abra uma conversa com o **BMad Master**
2. Envie: `ative o party mode` (ou `party-mode`, ou `4`)

**Resultado:**
- Todos os agentes se movem para a Conference Room
- O indicador de sessao ativa aparece
- Cada agente pode ser consultado individualmente

**Para desativar:**
- Envie: `exit` (ou `5`)

### 4.2 Outros Workflows

Os agentes suportam diversos workflows do BMAD Method:

| Workflow | Agente Principal | Descricao |
|----------|-----------------|-----------|
| Product Brief | Analyst | Criacao do brief do produto |
| PRD | PM | Requisitos detalhados |
| Architecture | Architect | Definicao de arquitetura |
| Sprint Planning | SM | Planejamento do sprint |
| Dev Story | Dev | Implementacao de stories |
| Code Review | SM | Revisao de codigo |
| Document Project | Tech Writer | Documentacao |

---

## 5. Indicadores Visuais

### 5.1 Status dos Agentes

| Indicador | Significado |
|-----------|-------------|
| Circulo verde | Agente ativo/trabalhando |
| Circulo cinza | Agente ocioso |
| X vermelho | Agente offline |
| Barra de progresso | Progresso do sprint (%) |
| 💭 Bolha de pensamento | Agente processando comando |

### 5.2 Badges nos Agentes

Apos interacao, dois badges aparecem no card de cada agente:

| Posicao | Badge | Descricao |
|---------|-------|-----------|
| Canto superior esquerdo | Numero | Quantidade de mensagens trocadas |
| Canto superior direito | X/Y | Tokens consumidos (entrada/saida) |

### 5.3 Localizacao dos Agentes

| Local | Quando |
|-------|--------|
| Workspace | Estado padrao de trabalho |
| Conference Room | Durante Party Mode ou reunioes |
| Office | Agentes em tarefas de escritorio |
| Kitchen | Agentes em pausa |

---

## 6. Memoria e Persistencia

### 6.1 Conversas

- Suas conversas com os agentes sao **salvas automaticamente** a cada 30 segundos
- Ao fechar o navegador, o historico e preservado
- Ao reabrir o painel, conversas anteriores estao disponiveis ao clicar no agente

### 6.2 Sessoes de Chat

- Cada agente mantem uma sessao de chat independente com o LLM
- O contexto da conversa e mantido entre mensagens
- Se o servidor reiniciar, as sessoes sao restauradas automaticamente

### 6.3 Memory Bank

O sistema mantem um "banco de memorias" por agente que inclui:
- Decisoes tecnicas tomadas
- Contexto do projeto
- Preferencias do usuario
- Notas de sessoes anteriores

Essas memorias sao automaticamente injetadas quando um agente inicia uma nova sessao, dando-lhe contexto sobre o trabalho anterior.

---

## 7. Atalhos e Dicas

| Acao | Como |
|------|------|
| Abrir conversa | Click no agente |
| Selecionar multiplos | Ctrl + Click |
| Fechar conversa | Click no X (historico preservado) |
| Reabrir conversa | Click no agente novamente |
| Trazer janela para frente | Click na janela ou no agente |
| Parar processamento | Click no botao Stop (■) |
| Redimensionar janela | Arrastar bordas/cantos |
| Selecionar texto | Click e arraste dentro da conversa |
| Enviar mensagem | Enter no campo de texto |
| Ativar Party Mode | Enviar "party mode" ao BMad Master |
| Desativar Party Mode | Enviar "exit" ao BMad Master |

---

## 8. FAQ

**P: Por que o agente demora para responder?**
R: Respostas complexas podem levar de 10s a 2min dependendo da tarefa. O timer na janela mostra o tempo decorrido. Use o botao Stop se quiser cancelar.

**P: Posso conversar com varios agentes ao mesmo tempo?**
R: Sim! Cada agente tem sua propria janela de conversa. Use Ctrl+Click para enviar o mesmo comando a varios agentes simultaneamente.

**P: Meu historico de conversas sumiu. O que aconteceu?**
R: Se o servidor foi reiniciado antes do auto-save (30s), as ultimas mensagens podem ser perdidas. O sistema salva automaticamente e tambem ao fechar o navegador.

**P: Os agentes se lembram de conversas anteriores?**
R: Sim, dentro da mesma sessao. Se o servidor reiniciar, a sessao de chat e restaurada. Alem disso, o Memory Bank injeta contexto de sessoes anteriores em novas conversas.

**P: Como sei se um agente esta disponivel?**
R: Olhe o indicador de status na sidebar ou no workspace. Verde = ativo, cinza = ocioso, X vermelho = offline.

**P: Posso mover a janela de conversa?**
R: A janela e posicionada automaticamente, mas voce pode redimensiona-la arrastando as bordas. O sistema de z-index garante que a janela ativa fique sempre visivel.
