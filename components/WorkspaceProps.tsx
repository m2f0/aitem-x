"use client";

/**
 * Themed props per agent - pixel art objects on the desk
 */
interface WorkspacePropsProps {
  agentId: string;
}

const THEMES: Record<string, React.ReactNode> = {
  scribe: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="2" y="4" width="16" height="18" fill="#8B4513" stroke="#654321" strokeWidth="1" />
      <rect x="4" y="6" width="12" height="14" fill="#FFF8DC" />
      <line x1="6" y1="10" x2="14" y2="10" stroke="#333" strokeWidth="1" />
      <line x1="6" y1="14" x2="12" y2="14" stroke="#333" strokeWidth="1" />
      <rect x="18" y="8" width="2" height="12" fill="#8B4513" />
      <ellipse cx="19" cy="6" rx="2" ry="1" fill="#333" />
    </svg>
  ),
  atlas: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <circle cx="12" cy="12" r="10" fill="#1e3a5f" stroke="#4a90d9" strokeWidth="2" />
      <ellipse cx="12" cy="12" rx="6" ry="3" fill="#2d5a87" stroke="#4a90d9" strokeWidth="1" />
      <path d="M12 6 Q16 12 12 18 Q8 12 12 6" fill="none" stroke="#4a90d9" strokeWidth="1" />
      <path d="M6 12 Q12 8 18 12 Q12 16 6 12" fill="none" stroke="#4a90d9" strokeWidth="1" />
    </svg>
  ),
  pixel: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="4" width="16" height="16" fill="#2d2d2d" stroke="#e91e63" strokeWidth="2" />
      <rect x="6" y="6" width="4" height="4" fill="#e91e63" />
      <rect x="14" y="6" width="4" height="4" fill="#00ff88" />
      <rect x="6" y="14" width="4" height="4" fill="#00bcd4" />
      <rect x="14" y="14" width="4" height="4" fill="#ffeb3b" />
    </svg>
  ),
  sage: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="6" width="14" height="16" fill="#2d5016" stroke="#4a7c23" strokeWidth="1" />
      <rect x="6" y="8" width="10" height="12" fill="#3d6b1f" />
      <line x1="8" y1="12" x2="16" y2="12" stroke="#5a9c2e" strokeWidth="1" />
      <line x1="8" y1="16" x2="14" y2="16" stroke="#5a9c2e" strokeWidth="1" />
    </svg>
  ),
  sentinel: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <path d="M12 2 L14 8 L20 8 L15 12 L17 18 L12 14 L7 18 L9 12 L4 8 L10 8 Z" fill="#c0392b" stroke="#e74c3c" strokeWidth="1" />
    </svg>
  ),
  nova: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <circle cx="12" cy="12" r="8" fill="#1a1a2e" stroke="#9b59b6" strokeWidth="2" />
      <circle cx="12" cy="12" r="4" fill="#9b59b6" />
      <line x1="12" y1="4" x2="12" y2="8" stroke="#e91e63" strokeWidth="1" />
      <line x1="12" y1="16" x2="12" y2="20" stroke="#e91e63" strokeWidth="1" />
      <line x1="4" y1="12" x2="8" y2="12" stroke="#e91e63" strokeWidth="1" />
      <line x1="16" y1="12" x2="20" y2="12" stroke="#e91e63" strokeWidth="1" />
    </svg>
  ),
  vibe: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="2" y="8" width="4" height="12" fill="#333" rx="1" />
      <rect x="8" y="4" width="4" height="16" fill="#333" rx="1" />
      <rect x="14" y="6" width="4" height="14" fill="#333" rx="1" />
      <rect x="20" y="10" width="2" height="8" fill="#333" rx="1" />
      <rect x="2" y="18" width="20" height="2" fill="#555" />
    </svg>
  ),
  trendy: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="6" y="4" width="12" height="14" fill="#2d2d2d" stroke="#e91e63" strokeWidth="1" />
      <rect x="8" y="6" width="8" height="10" fill="#1a1a2e" />
      <circle cx="12" cy="12" r="3" fill="#e91e63" />
    </svg>
  ),
  closer: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <circle cx="12" cy="12" r="10" fill="#1a1a2e" stroke="#f39c12" strokeWidth="2" />
      <circle cx="12" cy="12" r="4" fill="#f39c12" />
      <line x1="12" y1="2" x2="12" y2="6" stroke="#f39c12" strokeWidth="1" />
      <line x1="12" y1="18" x2="12" y2="22" stroke="#f39c12" strokeWidth="1" />
      <line x1="2" y1="12" x2="6" y2="12" stroke="#f39c12" strokeWidth="1" />
      <line x1="18" y1="12" x2="22" y2="12" stroke="#f39c12" strokeWidth="1" />
    </svg>
  ),
  clavd: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="2" width="16" height="14" fill="#2d2d2d" stroke="#9b59b6" strokeWidth="1" />
      <rect x="6" y="4" width="12" height="10" fill="#1a1a2e" />
      <rect x="8" y="18" width="8" height="2" fill="#555" />
    </svg>
  ),
  "bmad-master": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <circle cx="12" cy="12" r="10" fill="#1a1a2e" stroke="#9b59b6" strokeWidth="2" />
      <path d="M8 10 L12 6 L16 10 L14 10 L14 16 L10 16 L10 10 Z" fill="#9b59b6" />
    </svg>
  ),
  "bmad-builder": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="12" width="16" height="8" fill="#f39c12" stroke="#e67e22" strokeWidth="1" />
      <rect x="8" y="8" width="8" height="4" fill="#f39c12" />
      <line x1="12" y1="4" x2="12" y2="8" stroke="#e67e22" strokeWidth="2" />
      <rect x="10" y="2" width="4" height="3" fill="#e67e22" />
    </svg>
  ),
  analyst: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="2" y="6" width="20" height="14" fill="#1a1a2e" stroke="#3498db" strokeWidth="1" />
      <polyline points="4,18 8,12 12,15 16,9 20,11" fill="none" stroke="#3498db" strokeWidth="1.5" />
    </svg>
  ),
  pm: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="2" width="16" height="20" fill="#1a1a2e" stroke="#2ecc71" strokeWidth="1" />
      <rect x="6" y="5" width="4" height="3" fill="#2ecc71" opacity="0.6" />
      <rect x="6" y="10" width="8" height="3" fill="#2ecc71" opacity="0.4" />
      <rect x="6" y="15" width="6" height="3" fill="#2ecc71" opacity="0.3" />
    </svg>
  ),
  architect: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <path d="M12 2 L22 20 L2 20 Z" fill="none" stroke="#e74c3c" strokeWidth="1.5" />
      <line x1="7" y1="14" x2="17" y2="14" stroke="#e74c3c" strokeWidth="1" />
      <line x1="12" y1="2" x2="12" y2="14" stroke="#e74c3c" strokeWidth="1" />
    </svg>
  ),
  sm: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="2" y="4" width="20" height="16" fill="#1a1a2e" stroke="#1abc9c" strokeWidth="1" />
      <line x1="2" y1="10" x2="22" y2="10" stroke="#1abc9c" strokeWidth="1" />
      <line x1="9" y1="4" x2="9" y2="20" stroke="#1abc9c" strokeWidth="1" />
      <rect x="11" y="12" width="4" height="3" fill="#1abc9c" opacity="0.5" />
    </svg>
  ),
  "ux-designer": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <circle cx="12" cy="12" r="9" fill="none" stroke="#e91e63" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="5" fill="none" stroke="#e91e63" strokeWidth="1" />
      <circle cx="12" cy="12" r="1.5" fill="#e91e63" />
    </svg>
  ),
  tea: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="8" width="16" height="12" fill="#1a1a2e" stroke="#27ae60" strokeWidth="1" />
      <path d="M6 12 L10 12 L10 16 L6 16 Z" fill="#27ae60" />
      <path d="M12 12 L18 12 L18 16 L12 16 Z" fill="none" stroke="#27ae60" strokeWidth="1" />
      <line x1="14" y1="14" x2="16" y2="14" stroke="#e74c3c" strokeWidth="1" />
    </svg>
  ),
  "tech-writer": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="4" width="14" height="18" fill="#FFF8DC" stroke="#8B4513" strokeWidth="1" />
      <line x1="6" y1="8" x2="16" y2="8" stroke="#333" strokeWidth="0.8" />
      <line x1="6" y1="11" x2="14" y2="11" stroke="#333" strokeWidth="0.8" />
      <line x1="6" y1="14" x2="15" y2="14" stroke="#333" strokeWidth="0.8" />
      <line x1="6" y1="17" x2="11" y2="17" stroke="#333" strokeWidth="0.8" />
    </svg>
  ),
  "game-designer": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="8" width="16" height="10" fill="#2d2d2d" stroke="#e74c3c" strokeWidth="1.5" />
      <circle cx="9" cy="13" r="2" fill="#e74c3c" />
      <rect x="14" y="11" width="2" height="2" fill="#3498db" />
      <rect x="14" y="14" width="2" height="2" fill="#2ecc71" />
    </svg>
  ),
  "game-architect": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="3" y="14" width="18" height="6" fill="#555" stroke="#777" strokeWidth="1" />
      <rect x="5" y="8" width="5" height="6" fill="#444" stroke="#666" strokeWidth="1" />
      <rect x="14" y="10" width="5" height="4" fill="#444" stroke="#666" strokeWidth="1" />
      <rect x="10" y="6" width="4" height="8" fill="#444" stroke="#666" strokeWidth="1" />
    </svg>
  ),
  "game-dev": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="4" width="16" height="12" fill="#1a1a2e" stroke="#00bcd4" strokeWidth="1.5" />
      <text x="7" y="13" fill="#00ff88" fontSize="7" fontFamily="monospace">&gt;_</text>
      <rect x="8" y="18" width="8" height="2" fill="#555" />
    </svg>
  ),
  "game-scrum-master": (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="2" y="4" width="20" height="16" fill="#1a1a2e" stroke="#f39c12" strokeWidth="1" />
      <rect x="4" y="7" width="4" height="10" fill="#e74c3c" opacity="0.6" />
      <rect x="10" y="10" width="4" height="7" fill="#f39c12" opacity="0.6" />
      <rect x="16" y="5" width="4" height="12" fill="#2ecc71" opacity="0.6" />
    </svg>
  ),
  dev: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="4" width="16" height="12" fill="#1a1a2e" stroke="#00bcd4" strokeWidth="1.5" />
      <text x="6" y="12" fill="#00ff88" fontSize="6" fontFamily="monospace">{ }</text>
      <rect x="8" y="18" width="8" height="2" fill="#555" />
    </svg>
  ),
  default: (
    <svg viewBox="0 0 24 24" className="workspace-prop">
      <rect x="4" y="8" width="16" height="10" fill="#2d2d2d" stroke="#00ff88" strokeWidth="1" />
      <rect x="6" y="10" width="12" height="6" fill="#1a1a2e" />
    </svg>
  ),
};

export function WorkspaceProps({ agentId }: WorkspacePropsProps) {
  return <>{THEMES[agentId] ?? THEMES.default}</>;
}
