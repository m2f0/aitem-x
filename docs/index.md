# AITeam-X — Índice de Documentação do Projeto

Índice principal para desenvolvimento assistido por IA. Use este documento como ponto de entrada para encontrar qualquer documentação do projeto.

---

## Visão Geral

- **Tipo:** Monolito Web (Next.js 15 App Router)
- **Linguagem Primária:** TypeScript
- **Arquitetura:** BFF (Backend For Frontend) em camadas
- **Stack:** React 19 + Three.js + CSS Custom Properties
- **Persistência:** File System (JSON / YAML / Markdown)

---

## Referência Rápida

- **Tech Stack:** Next.js 15, React 19, TypeScript 5, Three.js 0.183, R3F 9.5, MiniSearch 7.2
- **Entry Point:** `app/page.tsx` → health check → dashboard
- **Padrão Arquitetural:** Monolito BFF + File System DB
- **API Routes:** 22 endpoints (REST + SSE)
- **Componentes:** ~49 componentes React + hooks (~8.400 LOC)
- **LOC Total:** ~15.200

---

## Documentação Gerada

### Essenciais

- [Visão Geral do Projeto](./project-overview-aiteam-x.md) — resumo executivo, stack, métricas e funcionalidades
- [Arquitetura](./architecture-aiteam-x.md) — padrões, decisões, diagramas e camadas
- [Árvore de Código-fonte](./source-tree-analysis.md) — estrutura anotada com propósito de cada diretório

### Referência Técnica

- [Contratos de API](./api-contracts-aiteam-x.md) — todos os 22 endpoints com schemas de request/response
- [Inventário de Componentes](./component-inventory-aiteam-x.md) — ~49 componentes, hierarquia, estado e padrões
- [Guia de Desenvolvimento](./development-guide-aiteam-x.md) — setup, comandos, convenções e troubleshooting

---

## Documentação Existente (Pré-workflow)

### Guias de Usuário e Instalação

- [README Principal](../README.md) — introdução ao projeto (pt-br)
- [README English](../README.en.md) — English version
- [Guia do Usuário](./user-guide.md) — como usar o dashboard
- [Guia de Instalação](./installation-guide.md) — instruções de instalação

### Referência Técnica Existente

- [Arquitetura (original)](./architecture.md) — documentação de arquitetura original
- [Referência de API (original)](./api-reference.md) — referência de API original
- [Guia do Desenvolvedor (original)](./developer-guide.md) — guia de dev original
- [Catálogo de Agentes](./agent-catalog.md) — lista e descrição dos 14 agentes

### Sistema de Memória

- [Sistema de Memória](./memory-system.md) — visão geral do sistema de memória
- [Guia do Sistema de Memória](./memory-system-guide.md) — guia de uso
- [Comparação de Sistemas](./memory-system-comparison.md) — análise comparativa

### Estado e Sprint

- [Sprint Status](./sprint-status.yaml) — progresso atual do sprint (YAML)

### Superpowers (Features Futuras)

**Specs (Design):**

- [Context Profiles](./superpowers/specs/2026-03-17-context-profiles-design.md) — design de perfis de contexto
- [3D Scene Overhaul](./superpowers/specs/2026-03-18-3d-scene-overhaul-design.md) — redesign da cena 3D
- [Portability](./superpowers/specs/2026-03-18-portability-design.md) — portabilidade do projeto
- [Setup Wizard Web](./superpowers/specs/2026-03-19-setup-wizard-web-design.md) — wizard de setup web

**Plans (Implementação):**

- [Context Profiles Plan](./superpowers/plans/2026-03-17-context-profiles.md) — plano de implementação
- [3D Scene Overhaul Plan](./superpowers/plans/2026-03-18-3d-scene-overhaul.md) — plano de implementação
- [Portability Plan](./superpowers/plans/2026-03-18-portability.md) — plano de implementação
- [Setup Wizard Web Plan](./superpowers/plans/2026-03-19-setup-wizard-web.md) — plano de implementação

### Recursos Visuais

- [Screenshots](./screenshots/) — capturas de tela da interface (dashboard, chat, Memory Vault, filtros)

---

## Primeiros Passos

```bash
# 1. Clonar o repositório
git clone https://github.com/INOSX/AITeam.git
cd AITeam

# 2. Instalar dependências
npm install

# 3. Configurar o projeto
npm run setup

# 4. Iniciar o servidor de desenvolvimento
npm run dev
# Acesse http://localhost:3000
```

---

## Metadados

| Campo | Valor |
|-------|-------|
| Data de Geração | 2026-03-24 |
| Modo | initial_scan |
| Nível de Scan | exhaustive |
| Arquivos Gerados | 6 |
| Workflow | document-project v1.2.0 |
