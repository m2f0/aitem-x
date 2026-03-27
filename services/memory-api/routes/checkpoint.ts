import { Router } from "express";
import { checkpoint, recover } from "@/lib/memory/session";

function validateAgentId(agentId: string | null | undefined): agentId is string {
  return !!agentId && /^[\w\-]+$/.test(agentId);
}

export const checkpointRouter = Router();

checkpointRouter.post("/", async (req, res) => {
  const { agentId, messages, chatId, modelId } = req.body;

  if (!validateAgentId(agentId)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 500) {
    return res.status(400).json({ error: "Invalid messages" });
  }

  try {
    await checkpoint(agentId, messages, chatId, modelId);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

checkpointRouter.get("/", async (req, res) => {
  const agentId = req.query.agentId as string | undefined;

  if (!validateAgentId(agentId)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }

  try {
    const cp = await recover(agentId!);
    res.json({ checkpoint: cp });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});
