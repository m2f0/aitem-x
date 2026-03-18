import { NextRequest, NextResponse } from "next/server";
import { readSession, writeSession, clearSession } from "@/lib/bmad/parse-session";
import type { Location, SessionState } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = readSession();
    return NextResponse.json({ session });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to read session", detail: String(error) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body;

    if (action === "clear") {
      const session = clearSession();
      return NextResponse.json({ session, action: "cleared" });
    }

    const {
      activeWorkflow,
      workflowLabel = "",
      participants = [],
      location = "conference",
      startedBy = "system",
    } = body;

    if (!activeWorkflow || typeof activeWorkflow !== "string" || !/^[\w\-\s]{1,64}$/.test(activeWorkflow)) {
      return NextResponse.json(
        { error: "activeWorkflow is required (or use action:'clear')" },
        { status: 400 }
      );
    }

    const validLocations: Location[] = ["conference", "office", "kitchen", "workspace"];
    if (!validLocations.includes(location)) {
      return NextResponse.json(
        { error: `Invalid location. Valid: ${validLocations.join(", ")}` },
        { status: 400 }
      );
    }

    if (!Array.isArray(participants) || participants.length > 50) {
      return NextResponse.json({ error: "Invalid participants" }, { status: 400 });
    }
    const validParticipant = /^[\w\-]+$/;
    if (participants.some((p: unknown) => typeof p !== "string" || !validParticipant.test(p) || p.length > 64)) {
      return NextResponse.json({ error: "Invalid participants" }, { status: 400 });
    }

    if (typeof workflowLabel === "string" && workflowLabel.length > 128) {
      return NextResponse.json({ error: "workflowLabel too long" }, { status: 400 });
    }

    const session: SessionState = {
      activeWorkflow,
      workflowLabel: workflowLabel || activeWorkflow,
      participants,
      location,
      startedAt: new Date().toISOString(),
      startedBy,
    };

    const saved = writeSession(session);
    return NextResponse.json({ session: saved, action: "activated" });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to update session", detail: String(error) },
      { status: 500 }
    );
  }
}
