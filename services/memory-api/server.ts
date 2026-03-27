import express from "express";
import cors from "cors";
import { memoryRouter } from "./routes/memory.js";
import { sessionRouter } from "./routes/session.js";
import { sprintRouter } from "./routes/sprint.js";
import { configRouter } from "./routes/config.js";
import { workflowsRouter } from "./routes/workflows.js";
import { roomsRouter } from "./routes/rooms.js";
import { filesRouter } from "./routes/files.js";
import { vaultRouter } from "./routes/vault.js";
import { searchRouter } from "./routes/search.js";
import { compactRouter } from "./routes/compact.js";
import { checkpointRouter } from "./routes/checkpoint.js";
import { migrateRouter } from "./routes/migrate.js";
import { sessionStreamRouter } from "./routes/session-stream.js";

const app = express();
const PORT = parseInt(process.env.PORT || "3002", 10);

app.use(cors());
app.use(express.json({ limit: "10mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "memory-api" });
});

app.use("/api/memory", memoryRouter);
app.use("/api/memory/vault", vaultRouter);
app.use("/api/memory/search", searchRouter);
app.use("/api/memory/compact", compactRouter);
app.use("/api/memory/checkpoint", checkpointRouter);
app.use("/api/memory/migrate", migrateRouter);
app.use("/api/session/stream", sessionStreamRouter);
app.use("/api/session", sessionRouter);
app.use("/api/sprint", sprintRouter);
app.use("/api/config", configRouter);
app.use("/api/workflows", workflowsRouter);
app.use("/api/rooms", roomsRouter);
app.use("/api/files", filesRouter);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`[memory-api] listening on port ${PORT}`);
});
