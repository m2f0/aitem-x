import { NextResponse } from "next/server";
import { getAllAgentMenus } from "@/lib/bmad/parse-persona";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const menus = getAllAgentMenus();
    return NextResponse.json({ menus });
  } catch (error) {
    console.error("[/api/agents/menus] Error:", error);
    return NextResponse.json({ error: "Failed to load agent menus" }, { status: 500 });
  }
}
