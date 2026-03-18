import { NextResponse } from "next/server";
import { parseWorkflowManifest } from "@/lib/bmad/parse-workflows";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const workflows = parseWorkflowManifest();
    return NextResponse.json({ workflows });
  } catch (error) {
    console.error("[/api/workflows] Error:", error);
    return NextResponse.json({ error: "Failed to load workflows" }, { status: 500 });
  }
}
