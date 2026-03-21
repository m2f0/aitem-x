import { NextResponse } from "next/server";
import { acpManager } from "@/lib/acp-manager";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cached = acpManager.getCachedModels();
    if (cached) {
      return NextResponse.json({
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
      return NextResponse.json({
        available: true,
        currentModel: null,
        models: [],
        note: "ACP session did not return model configOptions",
      });
    }

    return NextResponse.json({
      available: true,
      currentModel: modelOption.currentValue,
      models: modelOption.options.map((o) => ({
        id: o.value,
        name: o.name,
        description: o.description ?? "",
      })),
    });
  } catch (err) {
    return NextResponse.json({
      available: false,
      models: [],
      error: err instanceof Error ? err.message : "ACP unavailable",
    });
  }
}
