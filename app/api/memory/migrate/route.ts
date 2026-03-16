// app/api/memory/migrate/route.ts
import { NextResponse } from "next/server";
import { migrateAll } from "@/lib/memory/migrate";

export async function POST() {
  try {
    const result = await migrateAll();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
