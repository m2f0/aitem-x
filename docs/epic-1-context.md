# Epic Technical Specification: Foundation

Date: 2026-03-12
Author: MaMFLux
Epic ID: 1
Status: Draft

---

## Overview

O Epic 1 (Foundation) estabelece a base técnica do projeto AITeam Team Overview. O Product Brief define uma aplicação web em React/Next.js com estética pixel art, desktop-first, consumindo dados mock inicialmente. Este epic cria o projeto do zero com Next.js (App Router), TypeScript, estrutura de pastas padronizada e variáveis CSS preparadas para o sistema visual pixel art. É pré-requisito para todos os demais épicos.

## Objectives and Scope

**In scope:**
- Inicialização do projeto Next.js com create-next-app
- TypeScript habilitado
- App Router configurado
- Estrutura de pastas: `app/`, `components/`, `lib/`, `public/`, `styles/`
- CSS global com variáveis para pixel art (cores, bordas, fonte)
- Scripts npm: `dev`, `build`, `start`, `lint`
- `image-rendering: pixelated` para sprites futuros
- Projeto executável com `npm run dev` sem erros

**Out of scope:**
- Componentes de UI
- Dados ou API
- Deploy ou CI/CD
- Testes automatizados (vem em épicos posteriores)

## System Architecture Alignment

O Product Brief especifica:
- **Plataforma:** Web (desktop-first)
- **Frontend:** React/Next.js
- **Estilo:** Pixel art via CSS + sprites, `image-rendering: pixelated`

O Epic 1 implementa apenas a camada de projeto e build. Não há backend ainda; a arquitetura será expandida no Epic 2 (Dados) e Epic 7 (Tempo Real).

## Detailed Design

### Services and Modules

| Módulo | Responsabilidade | Inputs | Outputs |
|--------|------------------|--------|---------|
| **Next.js App** | Framework React com SSR/SSG | — | Aplicação web |
| **app/** | Rotas e layouts (App Router) | — | Páginas |
| **components/** | Componentes React reutilizáveis | Props | JSX |
| **lib/** | Utilitários, tipos, hooks | — | Módulos exportáveis |
| **public/** | Assets estáticos (imagens, sprites) | — | Arquivos servidos |
| **styles/** | CSS global e variáveis | — | Estilos |

### Data Models and Contracts

Nenhum modelo de dados neste epic. Tipos e contratos serão definidos no Epic 2.

### APIs and Interfaces

Nenhuma API neste epic. A aplicação é estática na inicialização.

### Workflows and Sequencing

```
1. Executar: npx create-next-app@latest . --typescript --app --eslint
2. Configurar: estrutura de pastas (components/, lib/, styles/)
3. Adicionar: globals.css com variáveis CSS e image-rendering
4. Validar: npm run dev
```

## Non-Functional Requirements

### Performance

- Build deve completar em tempo razoável (< 60s para dev)
- Hot reload funcional para desenvolvimento

### Security

- Não aplicável neste epic (sem auth, sem dados sensíveis)

### Reliability/Availability

- N/A para MVP local

### Observability

- N/A neste epic (sem logging estruturado ainda)

## Dependencies and Integrations

**Dependências esperadas (Next.js 14+):**

| Pacote | Versão | Uso |
|--------|--------|-----|
| next | ^14 | Framework |
| react | ^18 | UI |
| react-dom | ^18 | Render |
| typescript | ^5 | Tipagem |
| eslint | ^8 | Linting |
| eslint-config-next | ^14 | Regras ESLint Next |

**Estrutura de pastas:**
```
/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   └── globals.css
├── components/
├── lib/
├── public/
├── styles/
├── package.json
├── tsconfig.json
└── next.config.js
```

## Acceptance Criteria (Authoritative)

1. **AC-1.1.1:** Projeto Next.js com App Router configurado e funcional
2. **AC-1.1.2:** TypeScript habilitado e sem erros de compilação
3. **AC-1.1.3:** Estrutura de pastas: `app/`, `components/`, `lib/`, `public/`, `styles/`
4. **AC-1.1.4:** CSS global com variáveis para pixel art (cores, bordas)
5. **AC-1.1.5:** `image-rendering: pixelated` aplicado para imagens/sprites
6. **AC-1.1.6:** Scripts `dev`, `build`, `start`, `lint` presentes e funcionais
7. **AC-1.1.7:** `npm run dev` inicia o servidor sem erros

## Traceability Mapping

| AC | Spec Section | Component | Test Idea |
|----|--------------|-----------|-----------|
| AC-1.1.1 | Detailed Design | App Router | Verificar app/layout.tsx e app/page.tsx existem |
| AC-1.1.2 | Dependencies | tsconfig.json | `npm run build` sem erros TS |
| AC-1.1.3 | Services/Modules | Estrutura | Verificar pastas existem |
| AC-1.1.4 | Detailed Design | styles/globals.css | Variáveis :root definidas |
| AC-1.1.5 | Objectives | globals.css | image-rendering: pixelated em img |
| AC-1.1.6 | Dependencies | package.json | Scripts dev, build, start, lint |
| AC-1.1.7 | Workflows | — | npm run dev retorna 0 |

## Risks, Assumptions, Open Questions

**Risks:**
- R1: Versão do Node.js incompatível — mitigar com .nvmrc ou documentar versão mínima (18+)

**Assumptions:**
- A1: Node.js 18+ disponível no ambiente
- A2: npm ou pnpm como gerenciador de pacotes

**Open Questions:**
- Q1: Usar pnpm ou yarn? (padrão: npm)

## Test Strategy Summary

- **Manual:** Executar `npm run dev` e validar que a página carrega
- **Manual:** Executar `npm run build` e validar build sem erros
- **Manual:** Executar `npm run lint` e validar sem erros
- **Automated:** Não aplicável neste epic (sem lógica de negócio)
