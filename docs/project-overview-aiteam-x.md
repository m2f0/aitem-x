# Visão Geral do Projeto — AITeam-X

**Nome:** AITeam-X
**Versão:** 0.12.0
**Licença:** MIT
**Repositório:** [github.com/INOSX/AITeam](https://github.com/INOSX/AITeam)
**Autor:** Mario Mayerle (mario@inosx.com)

---

## O que é

AITeam-X é um **dashboard visual em pixel art** para orquestrar agentes de IA do framework BMAD via Cursor IDE. A aplicação apresenta um escritório virtual interativo (2D e 3D) onde 14 agentes especializados podem ser visualizados, comandados e monitorados.

---

## Stack Resumido

| Camada | Tecnologia |
|--------|-----------|
| Frontend | React 19 + TypeScript + Three.js (R3F) |
| Framework | Next.js 15 (App Router) |
| Backend | API Routes (BFF Pattern) |
| Estilização | CSS Custom Properties + VT323 (~5.900 LOC) |
| Persistência | File System (JSON / YAML / Markdown) |
| Comunicação AI | Cursor Agent CLI + Cursor ACP (JSON-RPC 2.0) |
| Busca | MiniSearch (BM25) |
| Testes | Vitest + V8 coverage |

---

## Tipo de Repositório

**Monolito** — aplicação web única com frontend e backend no mesmo codebase.

---

## Métricas

| Métrica | Valor |
|---------|-------|
| LOC total | ~20.000 |
| Componentes React | ~44 |
| API Routes | 19 |
| Assets 3D (Kenney) | ~2.100 arquivos |
| Temas visuais | 2 (chibi, hybrid) |
| Agentes BMAD | 14 (4 módulos) |

---

## Funcionalidades Principais

1. **Escritório Virtual 2D/3D** — salas interativas onde agentes são visualizados
2. **Chat com Agentes IA** — comunicação via Cursor CLI ou ACP com streaming SSE
3. **Sistema de Memória** — vault persistente por agente com busca BM25 e compactação automática
4. **Compactação Automática** — extração heurística de insights, recorte de conversas e consolidação periódica (10min)
5. **Notificação de Atualização** — verifica npm registry e exibe banner quando há versão nova disponível
6. **Menu de Ajuda** — acesso rápido a setup, documentação e bug reports
7. **Party Mode** — todos os agentes em uma sala para colaboração
8. **Sprint Tracking** — acompanhamento de progresso via YAML
9. **Easter Eggs** — Konami code e interações secretas
10. **Ciclo Dia/Noite** — iluminação dinâmica baseada na hora local
11. **Multi-modelo** — suporte a Claude, GPT, Gemini, Grok, Kimi via Cursor

---

## Links para Documentação Detalhada

- [Arquitetura](./architecture-aiteam-x.md)
- [Contratos de API](./api-contracts-aiteam-x.md)
- [Inventário de Componentes](./component-inventory-aiteam-x.md)
- [Árvore de Código-fonte](./source-tree-analysis.md)
- [Guia de Desenvolvimento](./development-guide-aiteam-x.md)
