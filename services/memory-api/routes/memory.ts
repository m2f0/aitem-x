import { Router } from "express";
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

export const memoryRouter = Router();

memoryRouter.get("/", (req, res) => {
  const action = req.query.action as string | undefined;
  const agentId = req.query.agentId as string | undefined;

  if (action === "conversations") {
    if (agentId) {
      const msgs = loadLatestConversation(agentId);
      return res.json({ agentId, messages: msgs ?? [] });
    }
    const all = loadAllConversations();
    const result: Record<string, Array<{ role: string; text: string }>> = {};
    for (const [id, msgs] of all.entries()) {
      result[id] = msgs;
    }
    return res.json({ conversations: result });
  }

  if (action === "room-conversations") {
    const all = loadAllRoomConversations();
    const result: Record<string, unknown[]> = {};
    for (const [roomId, msgs] of all.entries()) {
      result[roomId] = msgs;
    }
    return res.json({ roomConversations: result });
  }

  if (action === "memory") {
    if (!validateAgentId(agentId ?? null)) {
      return res.status(400).json({ error: "Invalid parameter" });
    }
    const memory = loadMemoryBank(agentId!);
    return res.json({ agentId, memory });
  }

  return res.status(400).json({ error: "Invalid action" });
});

memoryRouter.post("/", (req, res) => {
  try {
    const { action, agentId, messages, section, text, modelId, conversations, roomConversations } = req.body;

    if (action === "save-conversation") {
      if (!validateAgentId(agentId) || !Array.isArray(messages)) {
        return res.status(400).json({ error: "Invalid parameter" });
      }
      saveConversation(agentId, messages, modelId);
      return res.json({ ok: true });
    }

    if (action === "save-conversations" && conversations) {
      for (const [id, msgs] of Object.entries(conversations)) {
        if (validateAgentId(id) && Array.isArray(msgs) && msgs.length > 0) {
          saveConversation(id, msgs as Array<{ role: string; text: string }>, modelId);
        }
      }
      if (roomConversations && typeof roomConversations === "object") {
        saveRoomConversations(roomConversations);
      }
      return res.json({ ok: true });
    }

    if (action === "save-room-conversations" && roomConversations) {
      saveRoomConversations(roomConversations);
      return res.json({ ok: true });
    }

    if (action === "append-memory") {
      if (!validateAgentId(agentId) || !validateSection(section)) {
        return res.status(400).json({ error: "Invalid parameter" });
      }
      if (typeof text !== "string" || text.length === 0 || text.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({ error: "Invalid text" });
      }
      appendMemory(agentId, section, {
        date: new Date().toISOString().split("T")[0],
        text,
      });
      return res.json({ ok: true });
    }

    if (action === "init-project") {
      initProjectMemory(req.body.projectName ?? "4AITEAM-X");
      return res.json({ ok: true });
    }

    return res.status(400).json({ error: "Invalid action" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return res.status(500).json({ error: msg });
  }
});
