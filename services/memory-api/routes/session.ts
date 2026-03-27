import { Router } from "express";
import { readSession, writeSession, clearSession } from "@/lib/bmad/parse-session";
import type { Location, SessionState } from "@/lib/types";

export const sessionRouter = Router();

sessionRouter.get("/", (_req, res) => {
  try {
    const session = readSession();
    res.json({ session });
  } catch (error) {
    res.status(500).json({ error: "Failed to read session", detail: String(error) });
  }
});

sessionRouter.post("/", (req, res) => {
  try {
    const { action } = req.body;

    if (action === "clear") {
      const session = clearSession();
      return res.json({ session, action: "cleared" });
    }

    const {
      activeWorkflow,
      workflowLabel = "",
      participants = [],
      location = "conference",
      startedBy = "system",
    } = req.body;

    if (!activeWorkflow || typeof activeWorkflow !== "string" || !/^[\w\-\s]{1,64}$/.test(activeWorkflow)) {
      return res.status(400).json({ error: "activeWorkflow is required (or use action:'clear')" });
    }

    const validLocations: Location[] = ["conference", "office", "kitchen", "workspace"];
    if (!validLocations.includes(location)) {
      return res.status(400).json({ error: `Invalid location. Valid: ${validLocations.join(", ")}` });
    }

    if (!Array.isArray(participants) || participants.length > 50) {
      return res.status(400).json({ error: "Invalid participants" });
    }
    const validParticipant = /^[\w\-]+$/;
    if (participants.some((p: unknown) => typeof p !== "string" || !validParticipant.test(p) || (p as string).length > 64)) {
      return res.status(400).json({ error: "Invalid participants" });
    }

    if (typeof workflowLabel === "string" && workflowLabel.length > 128) {
      return res.status(400).json({ error: "workflowLabel too long" });
    }

    const session: SessionState = {
      activeWorkflow,
      workflowLabel: workflowLabel || activeWorkflow,
      participants,
      location,
      startedAt: new Date().toISOString(),
      startedBy,
    };

    const saved = writeSession(session);
    res.json({ session: saved, action: "activated" });
  } catch (error) {
    res.status(500).json({ error: "Failed to update session", detail: String(error) });
  }
});
