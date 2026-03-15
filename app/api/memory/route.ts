import { NextRequest, NextResponse } from "next/server";
import {
  loadMemoryBank,
  appendMemory,
  saveConversation,
  loadLatestConversation,
  loadAllConversations,
  initProjectMemory,
} from "@/lib/bmad/memory-bank";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");
  const agentId = searchParams.get("agentId");

  if (action === "conversations") {
    if (agentId) {
      const msgs = loadLatestConversation(agentId);
      return NextResponse.json({ agentId, messages: msgs ?? [] });
    }
    const all = loadAllConversations();
    const result: Record<string, Array<{ role: string; text: string }>> = {};
    for (const [id, msgs] of all.entries()) {
      result[id] = msgs;
    }
    return NextResponse.json({ conversations: result });
  }

  if (action === "memory" && agentId) {
    const memory = loadMemoryBank(agentId);
    return NextResponse.json({ agentId, memory });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, agentId, messages, section, text } = body;

    if (action === "save-conversation" && agentId && messages) {
      saveConversation(agentId, messages);
      return NextResponse.json({ ok: true });
    }

    if (action === "save-conversations" && body.conversations) {
      for (const [id, msgs] of Object.entries(body.conversations)) {
        if (Array.isArray(msgs) && msgs.length > 0) {
          saveConversation(id, msgs as Array<{ role: string; text: string }>);
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "append-memory" && agentId && section && text) {
      appendMemory(agentId, section, {
        date: new Date().toISOString().split("T")[0],
        text,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "init-project") {
      initProjectMemory(body.projectName ?? "AITeam");
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
