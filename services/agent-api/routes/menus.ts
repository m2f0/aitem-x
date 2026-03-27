import { Router } from "express";
import { getAllAgentMenus } from "@/lib/bmad/parse-persona";

export const menusRouter = Router();

menusRouter.get("/", (_req, res) => {
  try {
    const menus = getAllAgentMenus();
    res.json({ menus });
  } catch (error) {
    console.error("[/api/agents/menus] Error:", error);
    res.status(500).json({ error: "Failed to load agent menus" });
  }
});
