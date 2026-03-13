import { NextResponse } from "next/server";
import { parseWorkflowManifest } from "@/lib/bmad/parse-workflows";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const workflows = parseWorkflowManifest();
    return NextResponse.json({ workflows });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to load workflows", detail: String(error) },
      { status: 500 }
    );
  }
}
