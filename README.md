# AITeam Team Overview

Painel visual em estilo pixel art para acompanhar em tempo real o status, localização e progresso dos agentes BMAD.

## Quick Start

```bash
npm install
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

## Scripts

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run start` | Servidor de produção |
| `npm run lint` | ESLint |

## Estrutura

```
├── app/           # App Router (layout, page, globals.css)
├── components/    # Componentes React
├── lib/           # Tipos, mock, hooks
├── public/        # Assets estáticos
├── styles/        # Estilos adicionais
└── docs/          # Product Brief, Epics, Sprint Status
```

## Features MVP

- ✅ Barra superior (título + relógio)
- ✅ Barra lateral com lista de agentes
- ✅ Filtros [ALL] / [WORKING]
- ✅ Indicadores de status e progresso
- ✅ Salas: Conference Room, Jarvis Office, Kitchen
- ✅ Grid de workspaces por agente
- ✅ Polling para atualização (8s)
- ✅ Estética pixel art (VT323, bordas, cores)

## Documentação

- [Product Brief](./docs/product-brief-AITeam-2026-03-12.md)
- [Epics & Stories](./docs/epics.md)
- [Sprint Status](./docs/sprint-status.yaml)
