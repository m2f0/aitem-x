// app/api/memory/checkpoint/route.ts
import { NextRequest, NextResponse } from "next/server";
import { checkpoint, recover } from "@/lib/memory/session";

function validateAgentId(agentId: string | null | undefined): agentId is string {
  return !!agentId && /^[\w\-]+$/.test(agentId);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { agentId, messages, chatId, modelId } = body;

  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 500) {
    return NextResponse.json({ error: "Invalid messages" }, { status: 400 });
  }

  try {
    await checkpoint(agentId, messages, chatId, modelId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const agentId = searchParams.get("agentId");

  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  try {
    const cp = await recover(agentId);
    return NextResponse.json({ checkpoint: cp });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
