import { NextRequest, NextResponse } from "next/server";
import {
  loadMemoryBank,
  appendMemory,
  saveConversation,
  loadLatestConversation,
  loadAllConversations,
  initProjectMemory,
  saveRoomConversations,
  loadAllRoomConversations,
} from "@/lib/bmad/memory-bank";

const VALID_SECTIONS = new Set(["decisions", "lessons", "tasks", "projects", "handoffs", "general"]);
const MAX_TEXT_LENGTH = 10_000;

function validateAgentId(id: string | null): id is string {
  return !!id && /^[\w\-]+$/.test(id) && id.length <= 64;
}

function validateSection(section: unknown): section is string {
  return typeof section === "string" && VALID_SECTIONS.has(section);
}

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

  if (action === "room-conversations") {
    const all = loadAllRoomConversations();
    const result: Record<string, unknown[]> = {};
    for (const [roomId, msgs] of all.entries()) {
      result[roomId] = msgs;
    }
    return NextResponse.json({ roomConversations: result });
  }

  if (action === "memory") {
    if (!validateAgentId(agentId)) {
      return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
    }
    const memory = loadMemoryBank(agentId);
    return NextResponse.json({ agentId, memory });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, agentId, messages, section, text, modelId } = body;

    if (action === "save-conversation") {
      if (!validateAgentId(agentId) || !Array.isArray(messages)) {
        return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
      }
      saveConversation(agentId, messages, modelId);
      return NextResponse.json({ ok: true });
    }

    if (action === "save-conversations" && body.conversations) {
      for (const [id, msgs] of Object.entries(body.conversations)) {
        if (validateAgentId(id) && Array.isArray(msgs) && msgs.length > 0) {
          saveConversation(id, msgs as Array<{ role: string; text: string }>, modelId);
        }
      }
      if (body.roomConversations && typeof body.roomConversations === "object") {
        saveRoomConversations(body.roomConversations);
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "save-room-conversations" && body.roomConversations) {
      saveRoomConversations(body.roomConversations);
      return NextResponse.json({ ok: true });
    }

    if (action === "append-memory") {
      if (!validateAgentId(agentId) || !validateSection(section)) {
        return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
      }
      if (typeof text !== "string" || text.length === 0 || text.length > MAX_TEXT_LENGTH) {
        return NextResponse.json({ error: "Invalid text" }, { status: 400 });
      }
      appendMemory(agentId, section, {
        date: new Date().toISOString().split("T")[0],
        text,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "init-project") {
      initProjectMemory(body.projectName ?? "4AITEAM-X");
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
