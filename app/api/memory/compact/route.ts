// app/api/memory/compact/route.ts
import { NextRequest, NextResponse } from "next/server";
import { runCompaction, getLastCompaction } from "@/lib/memory/compact";

export async function GET() {
  try {
    const last = getLastCompaction();
    return NextResponse.json({ lastCompaction: last });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const remoteAddr = req.headers.get("x-real-ip") ?? "";
  const isLocalhost =
    !forwardedFor &&
    (remoteAddr === "" || remoteAddr === "127.0.0.1" || remoteAddr === "::1");

  if (!isLocalhost) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await runCompaction();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
