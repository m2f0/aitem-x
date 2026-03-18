// app/api/memory/migrate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { migrateAll } from "@/lib/memory/migrate";

export async function POST(req: NextRequest) {
  // Operação destrutiva — restringir a localhost
  const forwardedFor = req.headers.get("x-forwarded-for");
  const remoteAddr = req.headers.get("x-real-ip") ?? "";
  const isLocalhost = !forwardedFor && (remoteAddr === "" || remoteAddr === "127.0.0.1" || remoteAddr === "::1");
  if (!isLocalhost) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await migrateAll();
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Migration failed" }, { status: 500 });
  }
}
