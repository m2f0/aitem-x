import { Router } from "express";
import { readSession, addSSEClient } from "@/lib/bmad/parse-session";
import type { SessionState } from "@/lib/types";

export const sessionStreamRouter = Router();

sessionStreamRouter.get("/", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const send = (data: SessionState) => {
    try {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch {
      cleanup();
    }
  };

  res.write(": connected\n\n");
  send(readSession());

  const removeClient = addSSEClient(send);

  const heartbeat = setInterval(() => {
    try {
      res.write(": heartbeat\n\n");
    } catch {
      cleanup();
    }
  }, 15000);

  function cleanup() {
    clearInterval(heartbeat);
    removeClient();
  }

  req.on("close", cleanup);
});
