const chatSessions = new Map<string, string>();

export function getChatId(agentId: string): string | null {
  return chatSessions.get(agentId) ?? null;
}

export function setChatId(agentId: string, chatId: string): void {
  chatSessions.set(agentId, chatId);
}

export function clearChatId(agentId: string): void {
  chatSessions.delete(agentId);
}

export function clearAllChats(): void {
  chatSessions.clear();
}
