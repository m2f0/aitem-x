import { NextResponse } from "next/server";
import { parseConfig } from "@/lib/bmad/parse-config";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const config = parseConfig();
    return NextResponse.json({ config });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to load config", detail: String(error) },
      { status: 500 }
    );
  }
}
