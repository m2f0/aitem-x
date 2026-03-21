import { NextResponse } from "next/server";
import { acpManager } from "@/lib/acp-manager";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const client = await acpManager.getClient();
    return NextResponse.json({
      available: client.isAlive,
      mode: "acp",
      protocol: "JSON-RPC 2.0 over stdio",
    });
  } catch (err) {
    return NextResponse.json({
      available: false,
      error: err instanceof Error ? err.message : "ACP unavailable",
    });
  }
}
