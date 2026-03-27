import { Router } from "express";
import { acpManager } from "@/lib/acp-manager";

export const acpRouter = Router();

acpRouter.get("/models", async (_req, res) => {
  try {
    const cached = acpManager.getCachedModels();
    if (cached) {
      return res.json({
        available: true,
        currentModel: cached.currentValue,
        models: cached.options.map((o) => ({
          id: o.value,
          name: o.name,
          description: o.description ?? "",
        })),
      });
    }

    const modelOption = await acpManager.discoverModels();

    if (!modelOption) {
      return res.json({
        available: true,
        currentModel: null,
        models: [],
        note: "ACP session did not return model configOptions",
      });
    }

    res.json({
      available: true,
      currentModel: modelOption.currentValue,
      models: modelOption.options.map((o) => ({
        id: o.value,
        name: o.name,
        description: o.description ?? "",
      })),
    });
  } catch (err) {
    res.json({
      available: false,
      models: [],
      error: err instanceof Error ? err.message : "ACP unavailable",
    });
  }
});
