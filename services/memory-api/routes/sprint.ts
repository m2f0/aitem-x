import { Router } from "express";
import { parseSprintStatus, updateSprintStatus } from "@/lib/bmad/parse-sprint";

export const sprintRouter = Router();

sprintRouter.get("/", (_req, res) => {
  try {
    const sprint = parseSprintStatus();
    res.json({ sprint });
  } catch (error) {
    res.status(500).json({ error: "Failed to load sprint status", detail: String(error) });
  }
});

sprintRouter.post("/", (req, res) => {
  try {
    const { storyKey, status } = req.body;

    if (!storyKey || !status) {
      return res.status(400).json({ error: "storyKey and status are required" });
    }

    const validStatuses = [
      "backlog", "drafted", "ready-for-dev",
      "in-progress", "review", "done",
      "contexted", "optional", "completed",
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Valid: ${validStatuses.join(", ")}` });
    }

    const sprint = updateSprintStatus(storyKey, status);
    res.json({ sprint, updated: { storyKey, status } });
  } catch (error) {
    res.status(500).json({ error: "Failed to update sprint", detail: String(error) });
  }
});
