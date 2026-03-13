# Product Brief: AITeam Team Overview

**Date:** 2026-03-12
**Author:** MaMFLux
**Context:** Ferramenta interna para desenvolvedores

---

## Executive Summary

O **AITeam Team Overview** é um painel visual em estilo pixel art que permite a desenvolvedores acompanhar em tempo real o status, localização e progresso dos agentes BMAD. A interface inspirada em jogos de simulação exibe uma barra lateral com lista de agentes e filtros, salas compartilhadas (conferência, escritório, cozinha) e um grid de workspaces individuais. O objetivo é responder à pergunta "quem está fazendo o quê e quanto falta?" de forma imediata e visualmente envolvente.

---

## Core Vision

### Problem Statement

Desenvolvedores que trabalham com múltiplos agentes BMAD (ATLAS, SAGE, SCRIBE, etc.) carecem de uma visão consolidada e em tempo real do estado da equipe. Hoje, saber quem está ativo, em qual tarefa, qual o progresso e onde cada agente "está" exige consultas dispersas ou logs. Isso dificulta a coordenação, o debug e a sensação de controle sobre o sistema.

### Problem Impact

- **Tempo perdido** verificando status de agentes de forma manual
- **Falta de visibilidade** para identificar gargalos ou agentes ociosos
- **Experiência fragmentada** ao invés de um "painel de comando" unificado

### Proposed Solution

Um dashboard web em estilo pixel art que representa visualmente a equipe de agentes como personagens em um escritório virtual. Cada agente tem um workspace, pode estar em salas compartilhadas, e exibe indicadores de status (working, idle, offline) e progresso (barras de progresso, percentuais). Filtros permitem ver [ALL] ou apenas [WORKING]. A estética retro cria identidade visual forte e diferencia o produto.

### Key Differentiators

- **Estética pixel art** — identidade visual memorável, inspirada em sim managers
- **Metáfora espacial** — salas e workspaces tornam o estado abstrato concreto
- **Foco em desenvolvedores** — prioriza clareza técnica e métricas relevantes
- **Sem dependências externas no MVP** — dados mock ou API própria, sem integrações

---

## Target Users

### Primary Users

**Desenvolvedores** que utilizam ou mantêm sistemas com agentes BMAD. Eles precisam:
- Ver quem está trabalhando em quê
- Identificar progresso de tarefas (%, tempo, fila)
- Entender a "localização" lógica dos agentes (em reunião, no workspace, etc.)
- Filtrar rapidamente por status (todos, trabalhando, ociosos)

Comportamento atual: consultam logs, APIs ou ferramentas dispersas. Valor esperado: um único painel que responda "status da equipe" em um olhar.

### User Journey

1. Desenvolvedor abre o Team Overview
2. Vê a barra lateral com todos os agentes e filtros [ALL] [WORKING]
3. Identifica visualmente quem está ativo (barras verdes, indicadores)
4. Clica em workspace ou sala para detalhes (futuro)
5. Usa métricas (progresso %, tempo) para priorizar ou debugar

---

## Success Metrics

### Business Objectives

- Validar que desenvolvedores usam o painel como fonte primária de status
- Reduzir tempo para responder "quem está fazendo o quê"

### Key Performance Indicators

- **Adoção:** % de sessões de desenvolvimento que incluem uso do Team Overview
- **Utilidade:** tempo médio para obter resposta sobre status da equipe (antes vs depois)
- **Engajamento:** interações por sessão (filtros, cliques em workspaces)

---

## MVP Scope

### Core Features

1. **Barra lateral (Team Status Overview)**
   - Lista de agentes com avatar, nome, status
   - Filtros [ALL] [WORKING] com contador (ex: 10/13)
   - Indicadores visuais: barra de progresso, círculo verde/vermelho

2. **Área central — Salas compartilhadas**
   - Conference Room
   - Jarvis Office
   - Kitchen
   - Representação pixel art com personagens quando presentes

3. **Grid de workspaces individuais**
   - Célula por agente (SCRIBE, ATLAS, CLAVD, SENTINEL, PIXEL, NOVA, VIBE, TRENDY, etc.)
   - Avatar, nome, ambiente de trabalho estilizado
   - Indicador de status (ativo, ausente, com problema)

4. **Barra superior**
   - Título "TEAM OVERVIEW"
   - Relógio em tempo real

5. **Barra inferior**
   - Avatares compactos dos agentes com indicadores de atividade

6. **Dados e estado**
   - API ou mock que fornece: agente, status, progresso, localização
   - Atualização em tempo real (WebSocket ou polling)

### Out of Scope for MVP

- Integrações com BMAD, Jira, Slack ou outros sistemas
- Edição de configurações de agentes
- Histórico de atividades
- Notificações push

### MVP Success Criteria

- Layout renderiza corretamente em desktop
- Filtros [ALL] e [WORKING] funcionam
- Dados mock exibem status e progresso de forma coerente
- Estética pixel art aplicada de forma consistente

### Future Vision

- Integração com BMAD para dados reais
- Clique em workspace/sala para detalhes da tarefa
- Histórico e analytics
- Suporte mobile responsivo
- Temas e customização visual

---

## Technical Preferences

- **Plataforma:** Web (desktop-first)
- **Frontend:** React/Next.js
- **Estilo:** Pixel art via CSS + sprites (PNG), `image-rendering: pixelated`
- **Backend:** API REST ou WebSocket para estado em tempo real
- **Estado:** In-memory ou Redis para MVP
- **Dados iniciais:** Mock; substituição por fonte real em fase posterior

---

## Risks and Assumptions

### Assumptions

- Desenvolvedores valorizam a metáfora visual (escritório, salas) para entender estado
- Pixel art não prejudica legibilidade das métricas
- Dados mock são suficientes para validar UX no MVP

### Risks

- **Complexidade de sprites:** muitos agentes e cenários podem exigir muitos assets — mitigar com reuso e placeholders iniciais
- **Performance em tempo real:** muitos agentes atualizando frequentemente — começar com polling, evoluir para WebSocket se necessário

---

_This Product Brief captures the vision and requirements for AITeam Team Overview._

_It was created through collaborative discovery (Party Mode brainstorm + Product Brief) and reflects the unique needs of this internal developer tool._

_Next: Use the PRD workflow to create detailed product requirements from this brief, or proceed to Create UX Design for wireframes and flows._
