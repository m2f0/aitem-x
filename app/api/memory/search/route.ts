// app/api/memory/search/route.ts
import { NextRequest, NextResponse } from "next/server";
import { search } from "@/lib/memory/search";
import type { VaultCategory } from "@/lib/memory/types";

function validateAgentId(agentId: string | null | undefined): agentId is string {
  return !!agentId && /^[\w\-]+$/.test(agentId);
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const q = searchParams.get("q") ?? "";
  const rawAgentId = searchParams.get("agentId");
  const category = (searchParams.get("category") as VaultCategory) ?? undefined;
  const rawLimit = Number(searchParams.get("limit") ?? "10");
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

  if (rawAgentId !== null && !validateAgentId(rawAgentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  const agentId = rawAgentId ?? undefined;

  if (!q.trim()) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await search(q, { agentId, category, limit });
    return NextResponse.json({ results });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
