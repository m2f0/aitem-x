import express from "express";
import cors from "cors";
import { agentsRouter } from "./routes/agents.js";
import { commandRouter } from "./routes/command.js";
import { menusRouter } from "./routes/menus.js";
import { acpRouter } from "./routes/acp.js";
import { bridgeRouter } from "./routes/bridge.js";
import { terminalRouter } from "./routes/terminal.js";
import { versionRouter } from "./routes/version.js";

const app = express();
const PORT = parseInt(process.env.PORT || "3001", 10);

app.use(cors());
app.use(express.json({ limit: "10mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "agent-api" });
});

app.use("/api/agents/command", commandRouter);
app.use("/api/agents/menus", menusRouter);
app.use("/api/agents", agentsRouter);
app.use("/api/acp", acpRouter);
app.use("/api/bridge", bridgeRouter);
app.use("/api/terminal", terminalRouter);
app.use("/api/version", versionRouter);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`[agent-api] listening on port ${PORT}`);
});
