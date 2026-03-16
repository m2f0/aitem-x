const STORAGE_KEY = "aiteam-synergy";

export interface SynergyPair {
  a: string;
  b: string;
  score: number;
}

export interface SynergyData {
  pairs: Record<string, number>; // "agentA::agentB" → score
  lastUpdated: number;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function load(): SynergyData {
  if (typeof window === "undefined") return { pairs: {}, lastUpdated: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { pairs: {}, lastUpdated: 0 };
}

function save(data: SynergyData) {
  if (typeof window === "undefined") return;
  data.lastUpdated = Date.now();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function recordInteraction(agentIds: string[], weight = 1) {
  if (agentIds.length < 2) return;
  const data = load();
  for (let i = 0; i < agentIds.length; i++) {
    for (let j = i + 1; j < agentIds.length; j++) {
      const key = pairKey(agentIds[i], agentIds[j]);
      data.pairs[key] = (data.pairs[key] ?? 0) + weight;
    }
  }
  save(data);
}

export function recordCoLocation(agentIds: string[]) {
  if (agentIds.length < 2) return;
  recordInteraction(agentIds, 0.1);
}

export function getSynergyPairs(): SynergyPair[] {
  const data = load();
  return Object.entries(data.pairs)
    .map(([key, score]) => {
      const [a, b] = key.split("::");
      return { a, b, score };
    })
    .sort((x, y) => y.score - x.score);
}

export function getAgentSynergies(agentId: string): { partnerId: string; score: number }[] {
  const data = load();
  const result: { partnerId: string; score: number }[] = [];
  for (const [key, score] of Object.entries(data.pairs)) {
    const [a, b] = key.split("::");
    if (a === agentId) result.push({ partnerId: b, score });
    else if (b === agentId) result.push({ partnerId: a, score });
  }
  return result.sort((x, y) => y.score - x.score);
}

export type SynergyLevel = "none" | "weak" | "medium" | "strong";

export function synergyLevel(score: number): SynergyLevel {
  if (score >= 10) return "strong";
  if (score >= 4) return "medium";
  if (score >= 1) return "weak";
  return "none";
}

export function getTopPairForAgent(agentId: string): { partnerId: string; score: number; level: SynergyLevel } | null {
  const synergies = getAgentSynergies(agentId);
  if (synergies.length === 0) return null;
  const top = synergies[0];
  return { ...top, level: synergyLevel(top.score) };
}
