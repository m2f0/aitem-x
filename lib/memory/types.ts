// lib/memory/types.ts

export type VaultCategory = "decisions" | "lessons" | "tasks" | "projects" | "handoffs";

export const VAULT_CATEGORIES: VaultCategory[] = [
  "decisions", "lessons", "tasks", "projects", "handoffs",
];

/**
 * Movido de components/MainContent.tsx.
 * Campo `internal` marca mensagens geradas internamente (ex: handoff summary)
 * que não devem ser renderizadas na UI nem persistidas no histórico.
 */
export interface ConversationMessage {
  role: "user" | "agent";
  text: string;
  internal?: boolean;
  targetAgentIds?: string[];
  diffs?: FileDiffData[];
}

export interface RoomMessage {
  role: "user" | "agent";
  text: string;
  agentId?: string;
  targetAgentIds?: string[];
}

export interface VaultEntry {
  id: string;           // Date.now().toString() — identificador único
  date: string;         // ISO datetime para display (ex: "2026-03-16T14:32")
  content: string;      // conteúdo markdown da entrada
  tags: string[];       // extraídas do conteúdo via regex /#(\w+)/g
  agentId: string;
  category: VaultCategory;
}

export interface Checkpoint {
  agentId: string;
  savedAt: number;      // Date.now() — numérico para comparação direta
  messages: ConversationMessage[];
  chatId?: string;
  modelId?: string;
}

export interface SearchResult {
  entry: VaultEntry;
  score: number;
  snippet: string;      // trecho de ~120 chars com match destacado
}

export interface InjectContext {
  projectContext: string;
  handoff?: string;
  decisions: SearchResult[];
  lessons: SearchResult[];
  tasks: string[];
  tokenEstimate: number;
  recovering?: boolean;  // true se há checkpoint recente para recuperar
  recoverySnapshot?: ConversationMessage[];
}

export interface FileDiffData {
  filePath: string;
  diff: string;
  originalContent: string;
  status: "pending" | "approved" | "denied";
}

export interface CompactionResult {
  timestamp: string;
  checkpointsCleaned: number;
  conversationsTrimmed: number;
  vaultEntriesMerged: number;
  indexRebuilt: boolean;
  legacyFilesCleaned: number;
}
