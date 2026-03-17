"use client";

interface ViewToggleProps {
  viewMode: "2d" | "3d";
  onToggle: () => void;
  className?: string;
}

export function ViewToggle({ viewMode, onToggle, className = "" }: ViewToggleProps) {
  return (
    <button
      type="button"
      className={`view-toggle view-toggle--${viewMode} ${className}`.trim()}
      onClick={onToggle}
      title={viewMode === "2d" ? "Alternar para visão 3D" : "Alternar para visão 2D"}
    >
      {viewMode === "2d" ? "3D" : "2D"}
    </button>
  );
}
