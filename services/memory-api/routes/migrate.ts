import { Router } from "express";
import { migrateAll } from "@/lib/memory/migrate";

export const migrateRouter = Router();

migrateRouter.post("/", async (_req, res) => {
  try {
    const result = await migrateAll();
    res.json(result);
  } catch {
    res.status(500).json({ error: "Migration failed" });
  }
});
