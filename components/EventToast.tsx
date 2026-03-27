"use client";

import { useEffect } from "react";

export interface ToastEvent {
  id: string;
  text: string;
  type: "success" | "error" | "info" | "milestone" | "warning";
  agentId?: string;
}

const TYPE_ICONS: Record<ToastEvent["type"], string> = {
  success: "✓",
  error: "✕",
  info: "!",
  milestone: "★",
  warning: "⚠",
};

const AUTO_DISMISS_MS = 4000;

interface EventToastProps {
  toasts: ToastEvent[];
  onDismiss: (id: string) => void;
}

export function EventToast({ toasts, onDismiss }: EventToastProps) {
  return (
    <div className="event-toast-container">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function Toast({ toast, onDismiss }: { toast: ToastEvent; onDismiss: (id: string) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div
      className={`event-toast event-toast--${toast.type}`}
      onClick={() => onDismiss(toast.id)}
    >
      <span className="event-toast__icon">{TYPE_ICONS[toast.type]}</span>
      <span className="event-toast__text">{toast.text}</span>
      <div className="event-toast__progress" />
    </div>
  );
}
