# Guia de Instalação — 4AITEAM-X

**Versão:** 1.0
**Atualizado:** 2026-03-18
**Público-alvo:** Desenvolvedores instalando 4AITEAM-X em uma nova máquina ou projeto

---

## Índice

1. [Pré-requisitos](#1-pré-requisitos)
2. [Instalação rápida](#2-instalação-rápida)
3. [Wizard de setup interativo](#3-wizard-de-setup-interativo)
4. [Configuração manual](#4-configuração-manual)
5. [Variáveis de ambiente](#5-variáveis-de-ambiente)
6. [Página de status do sistema](#6-página-de-status-do-sistema)
7. [Estrutura de arquivos criados](#7-estrutura-de-arquivos-criados)
8. [Casos de uso avançados](#8-casos-de-uso-avançados)
9. [Solução de problemas](#9-solução-de-problemas)

---

## 1. Pré-requisitos

Antes de instalar o 4AITEAM-X, você precisa ter:

| Requisito | Obrigatório | Como verificar |
|-----------|-------------|----------------|
| Node.js 18+ | Sim | `node --version` |
| BMAD Framework instalado | Sim | Verifique `bmad/_cfg/manifest.yaml` |
| Cursor IDE | Sim | Necessário para o Cursor Agent CLI |
| Git | Sim | `git --version` |

### Sobre o BMAD Framework

O 4AITEAM-X é um painel para o [BMAD Framework](https://github.com/bmad-framework). O BMAD precisa estar instalado **no mesmo diretório raiz** do projeto (ou em um caminho configurável via `AITEAM_BMAD_ROOT`).

A estrutura BMAD esperada é:

```
seu-projeto/
├── bmad/
│   ├── _cfg/
│   │   ├── manifest.yaml          ← identificação da instalação BMAD
│   │   └── agent-manifest.csv     ← lista de agentes disponíveis
│   ├── core/
│   │   └── config.yaml            ← configuração principal (user_name, language)
│   └── {módulo}/
│       └── config.yaml            ← configuração por módulo (project_name)
└── .cursor/
    └── rules/
        └── bmad/
            └── {módulo}/
                └── agents/
                    └── {agent}.mdc  ← personas dos agentes
```

### Sobre o Cursor Agent CLI

O 4AITEAM-X usa o Cursor Agent CLI para executar os agentes. Ele é instalado automaticamente quando você abre o projeto no **Cursor IDE** pela primeira vez.

- **Windows:** `%LOCALAPPDATA%\cursor-agent\versions\{versão}\`
- **macOS/Linux:** `~/.cursor-agent/versions/{versão}/`

---

## 2. Instalação rápida

### Opção A — Um comando (recomendado)

```bash
npx 4aiteam-x@latest
```

Cria o projeto no diretório atual (deve estar vazio). Para criar em uma pasta específica:

```bash
npx 4aiteam-x@latest meu-projeto
```

O comando baixa o template, instala dependências, executa o wizard de setup e inicia o servidor automaticamente.

### Opção B — Instalação manual

```bash
# 1. Clone o repositório
git clone https://github.com/INOSX/AITeam.git
cd AITeam

# 2. Instale as dependências
npm install

# 3. Execute o wizard de setup
npm run setup

# 4. Inicie o servidor
npm run dev
```

Acesse `http://localhost:3000`. O dashboard será carregado automaticamente se o setup foi concluído com sucesso.

---

## 3. Wizard de setup interativo

O wizard (`npm run setup`) guia você por 6 passos:

### Passo 1 — Verificação de config existente

Se `aiteam.config.json` já existir, o wizard pergunta se deseja reconfigurar:

```
Config existente encontrada. Reconfigurar? [s/N]:
```

- Digite `s` para reconfigurar
- Pressione Enter (ou qualquer outra tecla) para manter a config atual e sair

### Passo 2 — Descoberta do BMAD

O wizard detecta automaticamente a instalação BMAD em `./` (diretório atual):

```
Passo 2: Buscando instalação BMAD...
  ✓ BMAD v2025.3.1-abc123 encontrado — 14 agentes, 4 módulos
```

Se não encontrar, pede o caminho manualmente (até 3 tentativas):

```
  BMAD não encontrado em /seu/caminho.
  Informe o caminho para a raiz do projeto BMAD: /outro/caminho
```

> **Dica:** Para instalações onde o BMAD está em outro diretório, configure `AITEAM_BMAD_ROOT` no `.env.local` para não precisar informar o caminho a cada setup.

### Passo 3 — Verificação do Cursor CLI

```
Passo 3: Verificando Cursor Agent CLI...
  ✓ Cursor CLI encontrado em C:\Users\mario\AppData\Local\cursor-agent\versions\...\node.exe
```

Se não encontrado, o wizard continua (não é bloqueante):

```
  ⚠ Cursor Agent CLI não encontrado.
    Instale o Cursor (cursor.com) e abra o projeto ao menos uma vez para gerar o CLI.
    Você pode continuar o setup e instalar o Cursor depois.
```

### Passo 4 — Informações do projeto

O wizard pré-preenche com valores detectados do BMAD (se disponíveis):

```
Passo 4: Informações do projeto
  Nome do projeto [MeuProjeto]:
  Seu nome [Mario]:
  Idioma de comunicação [pt-br]:
```

Pressione Enter para aceitar o valor entre colchetes, ou digite um novo.

### Passo 5 — Localização dos módulos

Define em qual sala do escritório virtual cada módulo aparece:

```
Passo 5: Localização dos módulos
  Salas disponíveis: conference, office, kitchen, workspace

  Módulo "core" (1 agente) → conference [S/n]:
  Módulo "bmm" (8 agentes) → office [S/n]:
  Módulo "bmgd" (3 agentes) → kitchen [S/n]:
  Módulo "bmb" (2 agentes) → workspace [S/n]:
```

- Pressione Enter (ou `s`) para aceitar o padrão
- Digite `n` para escolher outra sala

**Salas disponíveis:**

| Sala | Uso sugerido |
|------|-------------|
| `conference` | Agente principal / master |
| `office` | Time de desenvolvimento |
| `kitchen` | Design / game dev |
| `workspace` | Builders / ferramentas |

### Passo 6 — Criação de arquivos e escrita da config

```
Passo 6: Criando arquivos de memória e salvando config...
  ✓ .memory/_project.md criado
  ✓ 14 arquivos de memória de agente criados
  ✓ aiteam.config.json salvo
```

**O que é criado:**

- `.memory/_project.md` — contexto compartilhado do projeto (injetado em todas as sessões de agentes)
- `.memory/{agent-id}.md` — banco de memória individual por agente
- `aiteam.config.json` — configuração do 4AITEAM-X (gitignored)

### Resumo final

```
══════════════════════════════
  Setup concluído com sucesso!
══════════════════════════════

  Projeto:  MeuProjeto
  Usuário:  Mario
  BMAD:     C:\caminho\absoluto (v2025.3.1)
  Agentes:  14
  Cursor:   ✓ encontrado

  Inicie o servidor com: npm run dev
```

---

## 4. Configuração manual

Caso prefira não usar o wizard, crie o arquivo `aiteam.config.json` manualmente na raiz do projeto:

```json
{
  "bmadRoot": "./",
  "locations": {
    "core": "conference",
    "bmm": "office",
    "bmgd": "kitchen",
    "bmb": "workspace"
  },
  "projectName": "Meu Projeto",
  "user": "Mario",
  "language": "pt-br",
  "setupComplete": true
}
```

> **Atenção:** `aiteam.config.json` está no `.gitignore` — cada desenvolvedor precisa criar o seu localmente.

### Campos do `aiteam.config.json`

| Campo | Tipo | Padrão | Descrição |
|-------|------|--------|-----------|
| `bmadRoot` | `string` | `"./"` | Caminho para a raiz da instalação BMAD |
| `locations` | `object` | ver abaixo | Sala por módulo BMAD |
| `projectName` | `string` | `""` | Nome do projeto (exibido na interface) |
| `user` | `string` | `""` | Nome do usuário (usado pelos agentes) |
| `language` | `string` | `"pt-br"` | Idioma de comunicação dos agentes |
| `setupComplete` | `boolean` | `false` | Se `false`, redireciona para `/setup` |

**Valores padrão de `locations`:**

```json
{
  "core": "conference",
  "bmm": "office",
  "bmgd": "kitchen",
  "bmb": "workspace"
}
```

---

## 5. Variáveis de ambiente

Crie um arquivo `.env.local` na raiz do projeto para variáveis de ambiente:

```env
# Sobrescreve bmadRoot do aiteam.config.json
# Útil para: CI/CD, BMAD em diretório externo, múltiplos projetos
AITEAM_BMAD_ROOT=/caminho/absoluto/para/bmad
```

### Prioridade de configuração

O sistema resolve `bmadRoot` na seguinte ordem (maior prioridade primeiro):

```
AITEAM_BMAD_ROOT (env var)
  ↓ se não definida
aiteam.config.json → bmadRoot
  ↓ se não existir
"./" (diretório atual)
```

### Casos de uso do `AITEAM_BMAD_ROOT`

**BMAD em diretório externo (monorepo):**
```env
AITEAM_BMAD_ROOT=../meu-projeto-bmad
```

**CI/CD (sem arquivo de config):**
```env
AITEAM_BMAD_ROOT=/home/runner/work/projeto/bmad
```

**Múltiplas instâncias do 4AITEAM-X:**
```bash
# Terminal 1 — Projeto A
AITEAM_BMAD_ROOT=../projeto-a npm run dev

# Terminal 2 — Projeto B (porta diferente)
AITEAM_BMAD_ROOT=../projeto-b PORT=3001 npm run dev
```

---

## 6. Página de status do sistema

Se o 4AITEAM-X detectar que o setup não está completo, redireciona automaticamente para `http://localhost:3000/setup`.

### Quando o redirect acontece

O redirect ocorre quando **qualquer uma** das condições abaixo for verdadeira:

- `aiteam.config.json` não existe
- `aiteam.config.json` existe mas `setupComplete` é `false`
- BMAD não encontrado no caminho configurado
- Nenhum agente descoberto

### Interpretando a página `/setup`

```
┌─────────────────────────────────────────┐
│ 4AITEAM-X — Setup                        │
│                                         │
│ STATUS DO SISTEMA                       │
│ ✓ BMAD     v2025.3.1 — 14 agentes em . │
│ ✗ Cursor   Não encontrado               │
│ ⚠ Config   Usando configuração padrão   │
│                                         │
│ AÇÕES NECESSÁRIAS                       │
│ ✗ Cursor Agent CLI não encontrado       │
│   → Instale o Cursor e abra o projeto   │
│ ⚠ aiteam.config.json ausente            │
│   → Execute npm run setup               │
│                                         │
│ COMO CONFIGURAR                         │
│ npm run setup                           │
│                                         │
│ [↻ Verificar novamente]                 │
└─────────────────────────────────────────┘
```

| Ícone | Significado |
|-------|-------------|
| `✓` verde | Componente funcionando |
| `⚠` amarelo | Aviso — não bloqueia, mas recomendado |
| `✗` vermelho | Erro — bloqueia o funcionamento |

Após resolver os problemas, clique em **↻ Verificar novamente** para re-checar sem recarregar a página.

---

## 7. Estrutura de arquivos criados

Após o setup completo, os seguintes arquivos existem no projeto:

```
seu-projeto/
├── aiteam.config.json          ← config do 4AITEAM-X (gitignored)
├── .env.local                  ← variáveis de ambiente (gitignored, opcional)
└── .memory/
    ├── _project.md             ← contexto compartilhado (injetado em toda nova sessão)
    ├── bmad-master.md          ← memória do agente bmad-master
    ├── dev.md                  ← memória do agente dev
    ├── pm.md                   ← memória do agente pm
    └── ...                     ← um arquivo por agente descoberto
```

### `.memory/_project.md`

Injetado automaticamente no início de cada nova conversa com qualquer agente. Use para:

- Contexto do projeto (stack, objetivos, decisões arquiteturais)
- Convenções do time
- Links importantes
- Estado atual do desenvolvimento

```markdown
# Meu Projeto

Contexto compartilhado do projeto para todos os agentes 4AITEAM-X.

## Stack
- Next.js 15 + TypeScript
- PostgreSQL + Prisma

## Decisões arquiteturais
- ...
```

### `.memory/{agent-id}.md`

Memória individual por agente. Injetada nas novas sessões daquele agente específico. Use para:

- Histórico de decisões relevantes
- Aprendizados e padrões identificados
- Contexto específico do papel do agente

---

## 8. Casos de uso avançados

### Instalação em uma nova máquina (mesmo projeto)

```bash
git clone https://github.com/seu-org/seu-projeto.git
cd seu-projeto
npm install

# aiteam.config.json NÃO veio do git (gitignored)
# Execute o setup novamente:
npm run setup

npm run dev
```

O wizard detecta o BMAD existente e recria apenas o `aiteam.config.json` e arquivos de memória ausentes (memórias existentes são preservadas se o `.memory/` foi commitado).

### Onboarding de novo desenvolvedor

```bash
# Desenvolvedor novo clona o repo
git clone ...
cd projeto
npm install
npm run setup   # ← wizard guia o desenvolvedor pelos 5 minutos de config
npm run dev
```

### Reconfigurar localização dos módulos

```bash
npm run setup
# Responda "s" quando perguntar "Reconfigurar?"
# Avance com Enter pelos passos 2-4
# Altere as salas no passo 5
```

Ou edite `aiteam.config.json` diretamente:

```json
{
  "locations": {
    "bmm": "conference"
  }
}
```

### BMAD em diretório externo

```bash
# Estrutura
projetos/
├── meu-bmad/          ← instalação BMAD
│   └── bmad/
└── aiteam-x/          ← 4AITEAM-X aqui

# .env.local dentro de aiteam-x/
AITEAM_BMAD_ROOT=../meu-bmad
```

Neste caso, `setupComplete: true` pode ser definido manualmente em `aiteam.config.json` após configurar o `AITEAM_BMAD_ROOT`.

---

## 9. Solução de problemas

### "BMAD não encontrado"

**Sintoma:** Wizard não detecta BMAD, ou página `/setup` mostra `✗ BMAD`.

**Verificações:**
```bash
# O arquivo existe?
ls bmad/_cfg/manifest.yaml

# AITEAM_BMAD_ROOT está correto?
echo $AITEAM_BMAD_ROOT

# O path no config está correto?
cat aiteam.config.json | grep bmadRoot
```

**Solução:** Configure `AITEAM_BMAD_ROOT` apontando para o diretório que contém `bmad/`.

---

### "Cursor Agent CLI não encontrado"

**Sintoma:** Página `/setup` mostra `⚠ Cursor CLI não encontrado`. Agentes respondem com erro ao enviar mensagens.

**Verificações:**
```bash
# Windows — verifique se o diretório existe:
ls "$LOCALAPPDATA\cursor-agent\versions\"

# macOS/Linux:
ls ~/.cursor-agent/versions/
```

**Solução:**
1. Instale o [Cursor IDE](https://cursor.com)
2. Abra o projeto no Cursor pelo menos uma vez
3. O CLI é instalado automaticamente na primeira abertura
4. Clique em **↻ Verificar novamente** na página `/setup`

---

### Dashboard não carrega — redirect loop

**Sintoma:** Navegador fica em loop entre `/` e `/setup`.

**Causa:** `setupComplete` está `false` no `aiteam.config.json`, mas o BMAD também não está acessível.

**Solução:**
```bash
# Verifique o conteúdo do config:
cat aiteam.config.json

# Se setupComplete for false:
npm run setup

# Se o bmadRoot estiver errado, edite aiteam.config.json:
{
  "bmadRoot": "/caminho/correto",
  "setupComplete": true
}
```

---

### Agentes não aparecem no dashboard

**Sintoma:** Dashboard abre mas lista de agentes está vazia.

**Verificações:**
```bash
# O CSV de agentes existe e tem dados?
cat bmad/_cfg/agent-manifest.csv

# A coluna "name" existe no header?
head -1 bmad/_cfg/agent-manifest.csv
```

**Causa provável:** `agent-manifest.csv` mal-formatado ou `bmadRoot` incorreto.

---

### Memórias dos agentes não carregam

**Sintoma:** Agentes não têm contexto de conversas anteriores.

**Verificações:**
```bash
# Os arquivos existem?
ls .memory/

# O arquivo do projeto existe?
cat .memory/_project.md
```

**Solução:** Execute `npm run setup` — o wizard cria os arquivos ausentes sem sobrescrever os existentes.

---

*Para reportar problemas: abra uma issue em [github.com/INOSX/AITeam](https://github.com/INOSX/AITeam)*
