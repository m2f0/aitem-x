# AITeam - Epic Breakdown

**Author:** MaMFLux
**Date:** 2026-03-12
**Source:** [Product Brief](./product-brief-AITeam-2026-03-12.md)
**Project Level:** MVP
**Target Scale:** Internal developer tool

---

## Overview

Este documento decompõe os requisitos do Product Brief do **AITeam Team Overview** em épicos e histórias implementáveis. O backlog está organizado para entrega incremental, com histórias pequenas o suficiente para conclusão em uma sessão focada.

### Estrutura de Épicos

| # | Épico | Objetivo | Histórias |
|---|-------|----------|-----------|
| 1 | Foundation | Estabelecer base do projeto | 1 |
| 2 | Modelo de Dados e Mock | Dados para exibição | 2 |
| 3 | Layout Base e Estética | Shell e sistema visual pixel art | 3 |
| 4 | Barra Lateral (Team Status) | Lista de agentes e filtros | 3 |
| 5 | Salas Compartilhadas | Conference Room, Jarvis Office, Kitchen | 2 |
| 6 | Grid de Workspaces | Células individuais por agente | 2 |
| 7 | Atualização em Tempo Real | Polling ou WebSocket | 1 |

**Sequenciamento:** Foundation → Dados → Layout → Componentes (Sidebar → Salas → Workspaces) → Tempo Real

---

## Epic 1: Foundation

Estabelecer a base técnica do projeto: estrutura Next.js, dependências, pipeline de build e convenções para o desenvolvimento do Team Overview.

### Story 1.1: Project Setup e Infraestrutura Base

**Como** desenvolvedor,
**quero** um projeto Next.js configurado com estrutura de pastas e dependências,
**para que** possa implementar o Team Overview com base sólida.

**Critérios de Aceite:**

**Dado** que não existe um projeto Next.js no repositório
**Quando** executo a inicialização do projeto
**Então** tenho:
- Next.js (App Router) configurado
- Estrutura de pastas: `app/`, `components/`, `lib/`, `public/`, `styles/`
- TypeScript habilitado
- CSS global com variáveis para pixel art (cores, bordas)
- Scripts: `dev`, `build`, `start`, `lint`

**E** o projeto roda com `npm run dev` sem erros

**Pré-requisitos:** Nenhum

**Notas Técnicas:** Usar `create-next-app` com TypeScript e App Router. Configurar `image-rendering: pixelated` para sprites futuros.

---

## Epic 2: Modelo de Dados e Mock

Definir o modelo de dados dos agentes e fornecer dados mock para alimentar a interface durante o desenvolvimento.

### Story 2.1: Modelo de Dados e Tipos

**Como** desenvolvedor,
**quero** tipos TypeScript que representem agentes, status e localização,
**para que** a aplicação tenha contrato de dados consistente.

**Critérios de Aceite:**

**Dado** que preciso representar o estado dos agentes
**Quando** defino os tipos
**Então** existem interfaces para:
- `Agent`: id, name, status, progress?, location, workspaceId?, avatar
- `AgentStatus`: 'working' | 'idle' | 'offline' | 'in-meeting'
- `Location`: 'conference' | 'office' | 'kitchen' | 'workspace'

**E** os tipos estão em `lib/types.ts` ou equivalente

**Pré-requisitos:** Story 1.1

**Notas Técnicas:** Manter tipos alinhados ao Product Brief. Avatar pode ser string (URL) ou path.

### Story 2.2: Dados Mock e Fonte de Dados

**Como** desenvolvedor,
**quero** dados mock de agentes BMAD (ATLAS, SAGE, SCRIBE, etc.),
**para que** possa desenvolver a UI sem backend real.

**Critérios de Aceite:**

**Dado** que a aplicação precisa exibir agentes
**Quando** carrego os dados mock
**Então** tenho pelo menos 10 agentes com:
- Nomes (ATLAS, CLAVD, CLIP, CLOSER, NOVA, ORACLE, PIXEL, SAGE, SCRIBE, TRENDY, etc.)
- Status variados (working, idle, offline)
- Progresso (0-100) onde aplicável
- Localização (conference, office, kitchen, workspace)
- workspaceId para agentes em workspace

**E** os dados estão em `lib/mock-agents.ts` ou `data/agents.json`

**Pré-requisitos:** Story 2.1

**Notas Técnicas:** Placeholder para avatar (pode ser emoji ou ícone inicial). Dados devem cobrir cenários: agentes em sala, em workspace, com progresso, ausentes.

---

## Epic 3: Layout Base e Estética Pixel Art

Criar o shell da aplicação (barras superior e inferior, grid principal) e o sistema visual pixel art.

### Story 3.1: Barra Superior e Barra Inferior

**Como** desenvolvedor,
**quero** barras superior e inferior com título e relógio,
**para que** a interface tenha identidade e contexto temporal.

**Critérios de Aceite:**

**Dado** que o usuário abre o Team Overview
**Quando** a página carrega
**Então** a barra superior exibe:
- "TEAM OVERVIEW" (ou "TEAM OVERVIEW v1.0") à esquerda
- Relógio em tempo real (formato 12h, ex: 00:06 PM) à direita
- Estilo pixel art: bordas marcadas, fundo escuro, texto legível

**E** a barra inferior exibe área reservada para avatares compactos (pode ser placeholder inicial)

**Pré-requisitos:** Story 1.1

**Notas Técnicas:** Usar CSS para pixel art. Relógio com `setInterval` ou hook. Barra inferior pode ser estrutura vazia inicialmente.

### Story 3.2: Shell do Layout (Sidebar + Área Principal)

**Como** desenvolvedor,
**quero** layout com barra lateral fixa e área de conteúdo em grid,
**para que** a estrutura corresponda ao design do Product Brief.

**Critérios de Aceite:**

**Dado** que a página está montada
**Quando** renderizo o layout
**Então** tenho:
- Barra lateral esquerda (sidebar) com largura fixa (~200-250px)
- Área central + direita em grid para salas e workspaces
- Layout responsivo ao viewport (desktop-first)
- Scroll na área de conteúdo se necessário

**E** o layout usa Flexbox ou CSS Grid

**Pré-requisitos:** Story 3.1

**Notas Técnicas:** Sidebar fixa, content flexível. Preparar slots para: lista de agentes (sidebar), salas (centro), grid de workspaces (direita).

### Story 3.3: Sistema de Design Pixel Art

**Como** desenvolvedor,
**quero** variáveis CSS e convenções para estética pixel art consistente,
**para que** todos os componentes sigam o mesmo visual.

**Critérios de Aceite:**

**Dado** que preciso aplicar estilo pixel art
**Quando** uso o sistema de design
**Então** tenho:
- Cores: fundo escuro, bordas vermelhas/coloridas, texto branco
- Bordas: 2-4px sólidas, cantos retos ou levemente pixelados
- Fonte: monospace ou pixel-style (ex: Press Start 2P, VT323, ou similar)
- `image-rendering: pixelated` para imagens/sprites

**E** variáveis em `:root` ou arquivo de tema

**Pré-requisitos:** Story 1.1

**Notas Técnicas:** Documentar paleta e tokens no código. Sprites podem vir em Story posterior.

---

## Epic 4: Barra Lateral (Team Status Overview)

Implementar a lista de agentes na sidebar com filtros e indicadores de status.

### Story 4.1: Lista de Agentes na Sidebar

**Como** desenvolvedor,
**quero** ver a lista de agentes com avatar e nome na barra lateral,
**para que** saiba quem compõe a equipe.

**Critérios de Aceite:**

**Dado** que há dados mock de agentes
**Quando** a sidebar é renderizada
**Então** cada agente exibe:
- Avatar (placeholder ou ícone)
- Nome do agente (ex: ATLAS, SAGE, SCRIBE)
- Painel com fundo azul escuro e texto branco

**E** a lista é scrollável se houver muitos agentes

**Pré-requisitos:** Story 2.2, Story 3.2

**Notas Técnicas:** Componente `AgentListItem` ou similar. Consumir dados do mock.

### Story 4.2: Filtros [ALL] e [WORKING]

**Como** desenvolvedor,
**quero** filtrar a lista por [ALL] ou [WORKING],
**para que** possa focar em agentes ativos quando necessário.

**Critérios de Aceite:**

**Dado** que a sidebar está visível
**Quando** clico em [ALL]
**Então** todos os agentes são exibidos

**Quando** clico em [WORKING]
**Então** apenas agentes com status 'working' são exibidos

**E** o contador exibe "X/Y" (ex: 10/13) indicando filtrados/total

**Pré-requisitos:** Story 4.1

**Notas Técnicas:** Estado local (useState) para filtro. Contador dinâmico.

### Story 4.3: Indicadores de Status e Progresso

**Como** desenvolvedor,
**quero** ver indicadores visuais de status e progresso por agente,
**para que** identifique rapidamente quem está ativo e quanto falta.

**Critérios de Aceite:**

**Dado** que um agente está na lista
**Quando** o agente tem status 'working' e progresso
**Então** exibo barra de progresso verde e/ou percentual (ex: 45%, 80%)

**Quando** o agente está 'idle' ou 'offline'
**Então** exibo círculo verde (ativo) ou vermelho/x (ausente)

**E** agentes com problema exibem ícone vermelho "x" conforme design

**Pré-requisitos:** Story 4.1

**Notas Técnicas:** Componentes `ProgressBar`, `StatusIndicator`. Mapear status para ícones/cores.

---

## Epic 5: Salas Compartilhadas

Implementar as salas Conference Room, Jarvis Office e Kitchen com representação pixel art.

### Story 5.1: Componentes de Sala (Conference Room, Jarvis Office, Kitchen)

**Como** desenvolvedor,
**quero** ver as salas compartilhadas na área central,
**para que** entenda onde os agentes podem estar.

**Critérios de Aceite:**

**Dado** que a área central está montada
**Quando** renderizo as salas
**Então** exibo três painéis:
- Conference Room (mesa oval, quadro, personagens quando presentes)
- Jarvis Office (mesa com monitores, personagem)
- Kitchen (balcões, geladeira, micro-ondas, personagem)

**E** cada sala tem título e layout pixel art (CSS ou placeholders)

**Pré-requisitos:** Story 3.2, Story 2.2

**Notas Técnicas:** Componentes `ConferenceRoom`, `JarvisOffice`, `Kitchen`. Usar dados mock para saber quais agentes estão em cada sala. Placeholders visuais OK para MVP.

### Story 5.2: Personagens nas Salas

**Como** desenvolvedor,
**quero** ver personagens (avatares) nas salas quando agentes estão presentes,
**para que** a metáfora espacial faça sentido.

**Critérios de Aceite:**

**Dado** que um agente tem location 'conference', 'office' ou 'kitchen'
**Quando** renderizo a sala correspondente
**Então** o personagem/avatar do agente aparece na sala

**E** a posição é coerente com o layout (ex: sentado na mesa, atrás do balcão)

**Pré-requisitos:** Story 5.1

**Notas Técnicas:** Mapear location → sala. Usar avatar do agente (placeholder inicial). Posicionamento absoluto ou grid dentro da sala.

---

## Epic 6: Grid de Workspaces Individuais

Implementar as células de workspace por agente na área direita.

### Story 6.1: Célula de Workspace por Agente

**Como** desenvolvedor,
**quero** ver um grid de workspaces, um por agente,
**para que** visualize o espaço de trabalho individual de cada um.

**Critérios de Aceite:**

**Dado** que há agentes com location 'workspace'
**Quando** renderizo o grid
**Então** cada agente com workspace tem uma célula com:
- Nome do agente (ex: SCRIBE, ATLAS, CLAVD)
- Ambiente de trabalho estilizado (mesa, objetos temáticos por agente)
- Estilo pixel art consistente

**E** o grid é responsivo (ex: 2-4 colunas conforme largura)

**Pré-requisitos:** Story 3.2, Story 2.2

**Notas Técnicas:** Componente `WorkspaceCell`. Diferentes "temas" por agente (ex: SCRIBE com livro/pena, ATLAS com globo). Placeholders visuais OK.

### Story 6.2: Indicadores de Status nos Workspaces

**Como** desenvolvedor,
**quero** ver indicador de status (ativo, ausente, problema) em cada workspace,
**para que** identifique rapidamente o estado de cada agente.

**Critérios de Aceite:**

**Dado** que um workspace está no grid
**Quando** o agente está 'working'
**Então** exibo círculo verde ou indicador de atividade

**Quando** o agente está 'offline' ou com problema
**Então** exibo "x" vermelho no canto

**E** o indicador é visível e não obstrui o conteúdo

**Pré-requisitos:** Story 6.1

**Notas Técnicas:** Reutilizar lógica de Story 4.3. Posicionamento no canto do workspace.

---

## Epic 7: Atualização em Tempo Real

Permitir que os dados sejam atualizados periodicamente (polling) para simular tempo real.

### Story 7.1: Polling para Atualização de Dados

**Como** desenvolvedor,
**quero** que os dados dos agentes sejam atualizados periodicamente,
**para que** a interface reflita mudanças de status sem refresh manual.

**Critérios de Aceite:**

**Dado** que a aplicação está rodando
**Quando** passam N segundos (ex: 5-10)
**Então** os dados são recarregados (mock pode variar ou vir de API futura)

**E** a UI re-renderiza com os novos dados sem flicker excessivo

**Pré-requisitos:** Story 2.2, Stories 4.x, 5.x, 6.x

**Notas Técnicas:** Para MVP, o mock pode retornar dados ligeiramente diferentes a cada chamada (randomização) ou usar `setInterval` para trocar estado. Preparar para substituição por API/WebSocket posterior.

---

## Resumo para Implementação

| Epic | Stories | Dependências |
|------|---------|--------------|
| 1. Foundation | 1.1 | — |
| 2. Modelo de Dados | 2.1, 2.2 | 1.1 |
| 3. Layout Base | 3.1, 3.2, 3.3 | 1.1 |
| 4. Barra Lateral | 4.1, 4.2, 4.3 | 2.2, 3.2 |
| 5. Salas | 5.1, 5.2 | 2.2, 3.2 |
| 6. Workspaces | 6.1, 6.2 | 2.2, 3.2 |
| 7. Tempo Real | 7.1 | 4.x, 5.x, 6.x |

**Total:** 7 épicos, 14 histórias

---

_Para implementação: Use o workflow `create-story` para gerar planos de implementação individuais a partir deste breakdown._
_Use `story-context` para montar o Story Context XML antes de cada desenvolvimento._
