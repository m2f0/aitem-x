import { Router } from "express";
import { runCompaction, getLastCompaction } from "@/lib/memory/compact";

export const compactRouter = Router();

compactRouter.get("/", (_req, res) => {
  try {
    const last = getLastCompaction();
    res.json({ lastCompaction: last });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

compactRouter.post("/", async (req, res) => {
  try {
    const result = await runCompaction();
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});
