import { Router } from "express";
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

export const vaultRouter = Router();

vaultRouter.get("/", async (req, res) => {
  const agentId = req.query.agentId as string | undefined;
  const category = req.query.category as string | undefined;
  const counts = req.query.counts as string | undefined;

  if (!agentId) {
    try {
      const agents = await listAgents();
      return res.json({ agents });
    } catch (e) {
      return res.status(500).json({ error: String(e) });
    }
  }

  if (!validateAgentId(agentId)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }

  if (counts === "true") {
    try {
      const categoryCounts = await getCategoryCounts(agentId);
      return res.json({ counts: categoryCounts });
    } catch (e) {
      return res.status(500).json({ error: String(e) });
    }
  }

  if (!validateCategory(category ?? null)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }

  try {
    const entries = await readCategory(agentId, category as VaultCategory);
    res.json({ entries });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

vaultRouter.post("/", async (req, res) => {
  const { agentId, category, content, tags } = req.body;

  if (!validateAgentId(agentId)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!validateCategory(category)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!content) {
    return res.status(400).json({ error: "agentId, category e content são obrigatórios" });
  }

  try {
    const entry = await appendEntry(agentId, category as VaultCategory, content, tags);
    res.json({ entry });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

vaultRouter.put("/", async (req, res) => {
  const { agentId, category, id, content } = req.body;

  if (!validateAgentId(agentId)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!validateCategory(category)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!validateId(String(id ?? ""))) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!content) {
    return res.status(400).json({ error: "agentId, category, id e content são obrigatórios" });
  }

  try {
    await updateEntry(agentId, category as VaultCategory, id, content);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

vaultRouter.delete("/", async (req, res) => {
  const { agentId, category, id } = req.body;

  if (!validateAgentId(agentId)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!validateCategory(category)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }
  if (!validateId(String(id ?? ""))) {
    return res.status(400).json({ error: "Invalid parameter" });
  }

  try {
    await deleteEntry(agentId, category as VaultCategory, id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});
