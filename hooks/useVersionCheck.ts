"use client";

import { useEffect, useState, useCallback, useRef } from "react";

const DEBOUNCE_MS = 30 * 60_000; // 30 minutes
const LS_DISMISSED_KEY = "aiteam-dismissed-version";

interface VersionInfo {
  current: string;
  latest: string;
  hasUpdate: boolean;
}

export function useVersionCheck() {
  const [info, setInfo] = useState<VersionInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const lastCheckRef = useRef(0);

  const check = useCallback(async () => {
    const now = Date.now();
    if (now - lastCheckRef.current < DEBOUNCE_MS) return;
    lastCheckRef.current = now;

    try {
      const res = await fetch("/api/version/check");
      if (!res.ok) return;
      const data: VersionInfo = await res.json();
      setInfo(data);

      if (data.hasUpdate) {
        const dismissedVersion = localStorage.getItem(LS_DISMISSED_KEY);
        setDismissed(dismissedVersion === data.latest);
      }
    } catch {
      // Network error — silent fail
    }
  }, []);

  const dismiss = useCallback(() => {
    if (info?.latest) {
      localStorage.setItem(LS_DISMISSED_KEY, info.latest);
    }
    setDismissed(true);
  }, [info]);

  useEffect(() => {
    check();

    const onVisibility = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [check]);

  const showBanner = !!info?.hasUpdate && !dismissed;

  return { info, showBanner, dismiss };
}
