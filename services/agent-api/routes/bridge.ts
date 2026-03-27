import { Router } from "express";
import { acpManager } from "@/lib/acp-manager";

export const bridgeRouter = Router();

bridgeRouter.get("/", async (_req, res) => {
  try {
    const client = await acpManager.getClient();
    res.json({
      available: client.isAlive,
      mode: "acp",
      protocol: "JSON-RPC 2.0 over stdio",
    });
  } catch (err) {
    res.json({
      available: false,
      error: err instanceof Error ? err.message : "ACP unavailable",
    });
  }
});
