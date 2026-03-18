import { NextResponse } from "next/server";
import { parseAgentManifest } from "@/lib/bmad/parse-agents";
import { parseSprintStatus } from "@/lib/bmad/parse-sprint";
import { readSession } from "@/lib/bmad/parse-session";
import { mapAgentsToStatus } from "@/lib/bmad/agent-mapping";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const bmadAgents = parseAgentManifest();
    const sprint = parseSprintStatus();
    const session = readSession();
    const agents = mapAgentsToStatus(bmadAgents, sprint, session);
    return NextResponse.json({ agents, session, raw: bmadAgents });
  } catch (error) {
    console.error("[/api/agents] Error:", error);
    return NextResponse.json({ error: "Failed to load agents" }, { status: 500 });
  }
}
