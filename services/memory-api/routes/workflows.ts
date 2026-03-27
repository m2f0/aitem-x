import { Router } from "express";
import { parseWorkflowManifest } from "@/lib/bmad/parse-workflows";

export const workflowsRouter = Router();

workflowsRouter.get("/", (_req, res) => {
  try {
    const workflows = parseWorkflowManifest();
    res.json({ workflows });
  } catch (error) {
    console.error("[workflows] Error:", error);
    res.status(500).json({ error: "Failed to load workflows" });
  }
});
