"use client";

interface ThinkingBubbleProps {
  size?: "sm" | "md";
}

export function ThinkingBubble({ size = "md" }: ThinkingBubbleProps) {
  const scale = size === "sm" ? 0.7 : 1;
  const w = Math.round(40 * scale);
  const h = Math.round(32 * scale);

  return (
    <div className="thinking-bubble" style={{ width: w, height: h }}>
      {/* Trail clouds */}
      <div className="thinking-bubble__trail">
        <span className="thinking-bubble__cloud thinking-bubble__cloud--1" />
        <span className="thinking-bubble__cloud thinking-bubble__cloud--2" />
      </div>
      {/* Main bubble */}
      <svg
        className="thinking-bubble__svg"
        width={w}
        height={Math.round(22 * scale)}
        viewBox="0 0 20 11"
        style={{ imageRendering: "pixelated" }}
      >
        {/* Bubble outline */}
        <rect x="2" y="0" width="16" height="1" fill="#00ff88" />
        <rect x="1" y="1" width="1" height="1" fill="#00ff88" />
        <rect x="18" y="1" width="1" height="1" fill="#00ff88" />
        <rect x="0" y="2" width="1" height="7" fill="#00ff88" />
        <rect x="19" y="2" width="1" height="7" fill="#00ff88" />
        <rect x="1" y="9" width="1" height="1" fill="#00ff88" />
        <rect x="18" y="9" width="1" height="1" fill="#00ff88" />
        <rect x="2" y="10" width="16" height="1" fill="#00ff88" />
        {/* Fill */}
        <rect x="2" y="1" width="16" height="9" fill="#0f3460" />
        <rect x="1" y="2" width="1" height="7" fill="#0f3460" />
        <rect x="18" y="2" width="1" height="7" fill="#0f3460" />
        {/* Animated dots */}
        <rect className="thinking-dot thinking-dot--1" x="5" y="4" width="2" height="2" fill="#00ff88" />
        <rect className="thinking-dot thinking-dot--2" x="9" y="4" width="2" height="2" fill="#00ff88" />
        <rect className="thinking-dot thinking-dot--3" x="13" y="4" width="2" height="2" fill="#00ff88" />
      </svg>
    </div>
  );
}
