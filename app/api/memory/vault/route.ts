// app/api/memory/vault/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  readCategory,
  appendEntry,
  updateEntry,
  deleteEntry,
  listAgents,
  getCategoryCounts,
} from "@/lib/memory/vault";
import type { VaultCategory } from "@/lib/memory/types";

function validateAgentId(agentId: string | null): agentId is string {
  return !!agentId && /^[\w\-]+$/.test(agentId);
}

const VALID_CATEGORIES = new Set(["decisions", "lessons", "tasks", "projects", "handoffs"]);
function validateCategory(cat: string | null): cat is VaultCategory {
  return !!cat && VALID_CATEGORIES.has(cat);
}

function validateId(id: string | null): id is string {
  return !!id && /^\d+$/.test(id);
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const agentId = searchParams.get("agentId");
  const category = searchParams.get("category");
  const counts = searchParams.get("counts");

  // No agentId → list all agents
  if (!agentId) {
    try {
      const agents = await listAgents();
      return NextResponse.json({ agents });
    } catch (e) {
      return NextResponse.json({ error: String(e) }, { status: 500 });
    }
  }

  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  // counts=true → return category counts for agent
  if (counts === "true") {
    try {
      const categoryCounts = await getCategoryCounts(agentId);
      return NextResponse.json({ counts: categoryCounts });
    } catch (e) {
      return NextResponse.json({ error: String(e) }, { status: 500 });
    }
  }

  if (!validateCategory(category)) {
    return NextResponse.json(
      { error: "Invalid parameter" },
      { status: 400 }
    );
  }

  try {
    const entries = await readCategory(agentId, category);
    return NextResponse.json({ entries });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { agentId, category, content, tags } = body;

  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!validateCategory(category)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!content) {
    return NextResponse.json(
      { error: "agentId, category e content são obrigatórios" },
      { status: 400 }
    );
  }

  try {
    const entry = await appendEntry(agentId, category as VaultCategory, content, tags);
    return NextResponse.json({ entry });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const { agentId, category, id, content } = body;

  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!validateCategory(category)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!validateId(String(id ?? ""))) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!content) {
    return NextResponse.json(
      { error: "agentId, category, id e content são obrigatórios" },
      { status: 400 }
    );
  }

  try {
    await updateEntry(agentId, category as VaultCategory, id, content);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const body = await req.json();
  const { agentId, category, id } = body;

  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!validateCategory(category)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!validateId(String(id ?? ""))) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  try {
    await deleteEntry(agentId, category as VaultCategory, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
