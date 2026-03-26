import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import type { ChatRoom } from "@/lib/types";

export const dynamic = "force-dynamic";

const ROOMS_PATH = path.resolve(process.cwd(), "docs/chat-rooms.json");

function readRooms(): ChatRoom[] {
  try {
    if (!fs.existsSync(ROOMS_PATH)) return [];
    const raw = fs.readFileSync(ROOMS_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeRooms(rooms: ChatRoom[]): void {
  const dir = path.dirname(ROOMS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(ROOMS_PATH, JSON.stringify(rooms, null, 2));
}

export async function GET() {
  return NextResponse.json({ rooms: readRooms() });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, agentIds } = body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }
    if (!Array.isArray(agentIds) || agentIds.length < 2) {
      return NextResponse.json({ error: "At least 2 agents required" }, { status: 400 });
    }

    const room: ChatRoom = {
      id: Date.now().toString(),
      name: name.trim(),
      agentIds,
      createdAt: new Date().toISOString(),
    };

    const rooms = readRooms();
    rooms.push(room);
    writeRooms(rooms);

    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const body = await req.json();
    const { id } = body;

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const rooms = readRooms();
    const filtered = rooms.filter((r) => r.id !== id);

    if (filtered.length === rooms.length) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    writeRooms(filtered);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
