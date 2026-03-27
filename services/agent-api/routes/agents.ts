import { Router } from "express";
import { parseAgentManifest } from "@/lib/bmad/parse-agents";
import { parseSprintStatus } from "@/lib/bmad/parse-sprint";
import { readSession } from "@/lib/bmad/parse-session";
import { mapAgentsToStatus } from "@/lib/bmad/agent-mapping";

export const agentsRouter = Router();

agentsRouter.get("/", (_req, res) => {
  try {
    const bmadAgents = parseAgentManifest();
    const sprint = parseSprintStatus();
    const session = readSession();
    const agents = mapAgentsToStatus(bmadAgents, sprint, session);
    res.json({ agents, session, raw: bmadAgents });
  } catch (error) {
    console.error("[/api/agents] Error:", error);
    res.status(500).json({ error: "Failed to load agents" });
  }
});
