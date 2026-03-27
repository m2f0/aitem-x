import { Router } from "express";
import fs from "fs";
import path from "path";
import type { ChatRoom } from "@/lib/types";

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

export const roomsRouter = Router();

roomsRouter.get("/", (_req, res) => {
  res.json({ rooms: readRooms() });
});

roomsRouter.post("/", (req, res) => {
  try {
    const { name, agentIds } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "name is required" });
    }
    if (!Array.isArray(agentIds) || agentIds.length < 2) {
      return res.status(400).json({ error: "At least 2 agents required" });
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

    res.json({ room });
  } catch {
    res.status(400).json({ error: "Invalid request" });
  }
});

roomsRouter.delete("/", (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({ error: "id is required" });
    }

    const rooms = readRooms();
    const filtered = rooms.filter((r) => r.id !== id);

    if (filtered.length === rooms.length) {
      return res.status(404).json({ error: "Room not found" });
    }

    writeRooms(filtered);
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: "Invalid request" });
  }
});
