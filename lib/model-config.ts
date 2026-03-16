/**
 * Model configuration for Cursor Agent CLI.
 * Use --model <id> when invoking the CLI.
 */

export const MODEL_OPTIONS = [
  { id: "", label: "Padrão (Cursor)" },
  { id: "composer-1.5", label: "Composer 1.5" },
  { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
  { id: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet" },
  { id: "gpt-4o", label: "GPT-4o" },
] as const;

export type ModelId = (typeof MODEL_OPTIONS)[number]["id"];

export const STORAGE_KEY = "aiteam-model";

export function getStoredModel(): string {
  if (typeof window === "undefined") return "";
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v ?? "";
  } catch {
    return "";
  }
}

export function setStoredModel(modelId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, modelId);
  } catch { /* ignore */ }
}
