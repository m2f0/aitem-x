"use client";

import { useRouter } from "next/navigation";

export function SetupRefreshButton() {
  const router = useRouter();
  return (
    <button className="setup-refresh-btn" onClick={() => router.refresh()}>
      ↻ Verificar novamente
    </button>
  );
}
