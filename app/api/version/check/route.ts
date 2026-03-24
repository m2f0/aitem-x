import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/version";

const NPM_REGISTRY_URL = "https://registry.npmjs.org/aiteam-x/latest";
const CACHE_TTL_MS = 30 * 60_000; // 30 minutes
const FETCH_TIMEOUT_MS = 5_000;

let cached: { version: string; checkedAt: number } | null = null;

function compareSemver(local: string, remote: string): number {
  const a = local.split(".").map(Number);
  const b = remote.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) < (b[i] ?? 0)) return -1;
    if ((a[i] ?? 0) > (b[i] ?? 0)) return 1;
  }
  return 0;
}

export async function GET() {
  const now = Date.now();

  if (cached && now - cached.checkedAt < CACHE_TTL_MS) {
    const hasUpdate = compareSemver(APP_VERSION, cached.version) < 0;
    return NextResponse.json({
      current: APP_VERSION,
      latest: cached.version,
      hasUpdate,
      cachedAt: cached.checkedAt,
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const res = await fetch(NPM_REGISTRY_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`npm registry ${res.status}`);

    const data = await res.json();
    const latest = typeof data.version === "string" ? data.version.replace(/[^0-9.]/g, "") : APP_VERSION;

    cached = { version: latest, checkedAt: now };
    const hasUpdate = compareSemver(APP_VERSION, latest) < 0;

    return NextResponse.json({
      current: APP_VERSION,
      latest,
      hasUpdate,
      cachedAt: now,
    });
  } catch {
    return NextResponse.json({
      current: APP_VERSION,
      latest: cached?.version ?? APP_VERSION,
      hasUpdate: false,
      error: "npm registry unavailable",
    });
  }
}
