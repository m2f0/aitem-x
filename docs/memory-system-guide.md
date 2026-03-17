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

| Categoria | O que guarda |
|-----------|-------------|
| **Decisões** | Escolhas técnicas ou de projeto que foram tomadas — "decidimos usar SSE", "vamos adotar esse padrão" |
| **Lições** | Bugs corrigidos, problemas resolvidos, insights descobertos |
| **Handoffs** | Resumo do que foi feito na última sessão e o que vem a seguir |
| **Tarefas** | Itens abertos no formato de checklist (`[ ]` pendente / `[x]` concluído) |
| **Projeto** | Contexto geral do projeto — stack, arquitetura, objetivos |

Além do vault individual de cada agente, existe um arquivo `_project.md` compartilhado, injetado em todos os agentes. É o lugar certo para informações que qualquer agente precisa saber.

---

## Como a memória é populada?

Existem três formas:

### 1. Automaticamente ao fechar uma sessão

Quando você fecha a janela de chat de um agente, o sistema:
1. Salva um checkpoint da conversa
2. Coloca a sessão na fila para extração via LLM

O agente Cursor CLI então analisa a conversa e extrai automaticamente decisões, lições, tarefas abertas e um resumo (handoff). Essas entradas aparecem no vault com o badge **🤖 llm**.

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
Requer o servidor rodando em `localhost:3000`.

---

## Como o agente usa a memória?

Quando você inicia uma nova conversa com um agente, o sistema automaticamente:

1. Busca as decisões e lições mais relevantes para o que você está pedindo
2. Inclui o resumo da última sessão (handoff)
3. Lista todas as tarefas abertas do agente
4. Injeta o contexto do projeto (`_project.md`)

Tudo isso é passado silenciosamente no início da conversa — o agente recebe o contexto sem que você precise fazer nada.

---

## O badge 🤖 llm — o que é?

Entradas extraídas automaticamente pelo LLM aparecem marcadas com **🤖 llm** nos primeiros 10 minutos após a criação. Durante esse período você pode:

- **Revisar** o que foi extraído
- **Descartar** entradas incorretas clicando no botão **✕**

Após 10 minutos, a entrada vira uma memória normal e o badge desaparece.

---

## Dicas de uso

**Edite o `_project.md`** com informações que todos os agentes precisam saber — stack tecnológico, convenções do projeto, objetivos da sprint. Esse arquivo é injetado em todas as sessões de todos os agentes.

**Use a categoria "Tarefas"** para registrar itens de ação. O agente vê todas as tarefas abertas (`[ ]`) no início de cada sessão, o que ajuda a manter continuidade entre sessões longas.

**Revise os handoffs** após sessões importantes. O LLM faz um bom trabalho de resumo, mas para decisões críticas vale confirmar que o registro está correto.

**Busque antes de criar** — o Memory Vault tem busca por texto. Antes de adicionar uma entrada manualmente, vale buscar se aquela informação já não está registrada em outra categoria.

---

## O que NÃO é armazenado automaticamente

- Arquivos e imagens enviados na conversa
- Conteúdo de conversas que não foram encerradas pelo botão de fechar (apenas fechamento via `×` dispara o ciclo de memória)
- Conversas muito curtas (menos de 4 mensagens)

---

## Perguntas frequentes

**O agente não está lembrando de algo importante — o que faço?**
Abra o Memory Vault (🧠), vá à categoria correta e adicione a entrada manualmente. Ela será injetada na próxima sessão.

**Posso apagar tudo e começar do zero?**
Sim — delete as entradas pelo Memory Vault. O `_project.md` pode ser editado diretamente em texto.

**As memórias de um agente afetam outros agentes?**
Não diretamente. Cada agente tem seu vault isolado. A única memória compartilhada é o `_project.md`.

**Como sei o que o agente vai receber na próxima sessão?**
O agente recebe: último handoff + decisões/lições relevantes ao seu comando + todas as tarefas abertas + conteúdo do `_project.md`. Você pode ver essas entradas no Memory Vault antes de iniciar a conversa.
