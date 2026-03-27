import { Router } from "express";
import { parseConfig } from "@/lib/bmad/parse-config";

export const configRouter = Router();

configRouter.get("/", (_req, res) => {
  try {
    const config = parseConfig();
    res.json({ config });
  } catch (error) {
    res.status(500).json({ error: "Failed to load config", detail: String(error) });
  }
});
