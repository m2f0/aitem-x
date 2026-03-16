// app/api/memory/search/route.ts
import { NextRequest, NextResponse } from "next/server";
import { search } from "@/lib/memory/search";
import type { VaultCategory } from "@/lib/memory/types";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const q = searchParams.get("q") ?? "";
  const agentId = searchParams.get("agentId") ?? undefined;
  const category = (searchParams.get("category") as VaultCategory) ?? undefined;
  const limit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 10;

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
