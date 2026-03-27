import { Router } from "express";
import { search } from "@/lib/memory/search";
import type { VaultCategory } from "@/lib/memory/types";

function validateAgentId(agentId: string | null | undefined): agentId is string {
  return !!agentId && /^[\w\-]+$/.test(agentId);
}

export const searchRouter = Router();

searchRouter.get("/", async (req, res) => {
  const q = (req.query.q as string) ?? "";
  const rawAgentId = req.query.agentId as string | undefined;
  const category = (req.query.category as VaultCategory) ?? undefined;
  const rawLimit = Number(req.query.limit ?? "10");
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

  if (rawAgentId !== undefined && !validateAgentId(rawAgentId)) {
    return res.status(400).json({ error: "Invalid parameter" });
  }

  const agentId = rawAgentId ?? undefined;

  if (!q.trim()) {
    return res.json({ results: [] });
  }

  try {
    const results = await search(q, { agentId, category, limit });
    res.json({ results });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});
