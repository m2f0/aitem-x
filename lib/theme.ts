export type ThemeId = "pixel-bots" | "chibi" | "hybrid" | "teams";

export type AvatarSizeVar = "room" | "workspace" | "sidebar" | "bar" | "detail" | "list" | "mini";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  description: string;
  hasImageAvatars: boolean;
  logo: string | null; // null = text logo
}

export const THEMES: ThemeMeta[] = [
  {
    id: "pixel-bots",
    label: "Pixel Bots",
    description: "Cyberpunk escuro com robôs pixel art",
    hasImageAvatars: false,
    logo: "/images/logos/hybrid2.png",
  },
  {
    id: "chibi",
    label: "Chibi",
    description: "Estilo anime com cores quentes e suaves",
    hasImageAvatars: true,
    logo: "/images/logos/hybrid2.png",
  },
  {
    id: "hybrid",
    label: "Hybrid",
    description: "Mix tech de humanos e robôs",
    hasImageAvatars: true,
    logo: "/images/logos/hybrid2.png",
  },
  {
    id: "teams",
    label: "Teams",
    description: "Visual corporativo inspirado no Microsoft Teams",
    hasImageAvatars: false,
    logo: null,
  },
];

const STORAGE_KEY = "aiteam-theme";
const DEFAULT_THEME: ThemeId = "teams";

export function getStoredTheme(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME;
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored && isValidTheme(stored)) return stored;
  return DEFAULT_THEME;
}

export function setStoredTheme(id: ThemeId): void {
  localStorage.setItem(STORAGE_KEY, id);
}

export function isValidTheme(value: string): value is ThemeId {
  return value === "pixel-bots" || value === "chibi" || value === "hybrid" || value === "teams";
}

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function getAgentImagePath(theme: ThemeId, agentId: string): string | null {
  const meta = getThemeMeta(theme);
  if (!meta.hasImageAvatars) return null;
  return `/images/agents/${theme}/${agentId}.png`;
}

const SIZE_VAR_MAP: Record<AvatarSizeVar, string> = {
  room: "--avatar-room",
  workspace: "--avatar-workspace",
  sidebar: "--avatar-sidebar",
  bar: "--avatar-bar",
  detail: "--avatar-detail",
  list: "--avatar-list",
  mini: "--avatar-mini",
};

const SIZE_FALLBACK: Record<AvatarSizeVar, number> = {
  room: 36,
  workspace: 40,
  sidebar: 24,
  bar: 24,
  detail: 64,
  list: 32,
  mini: 20,
};

export function getAvatarSize(sizeVar: AvatarSizeVar): number {
  if (typeof window === "undefined") return SIZE_FALLBACK[sizeVar];
  const cssVar = SIZE_VAR_MAP[sizeVar];
  const raw = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
  const parsed = parseInt(raw, 10);
  return isNaN(parsed) ? SIZE_FALLBACK[sizeVar] : parsed;
}
