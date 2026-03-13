import { NextRequest, NextResponse } from "next/server";
import { parseSprintStatus, updateSprintStatus } from "@/lib/bmad/parse-sprint";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sprint = parseSprintStatus();
    return NextResponse.json({ sprint });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to load sprint status", detail: String(error) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { storyKey, status } = await req.json();

    if (!storyKey || !status) {
      return NextResponse.json(
        { error: "storyKey and status are required" },
        { status: 400 }
      );
    }

    const validStatuses = [
      "backlog", "drafted", "ready-for-dev",
      "in-progress", "review", "done",
      "contexted", "optional", "completed",
    ];

    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Valid: ${validStatuses.join(", ")}` },
        { status: 400 }
      );
    }

    const sprint = updateSprintStatus(storyKey, status);
    return NextResponse.json({ sprint, updated: { storyKey, status } });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to update sprint", detail: String(error) },
      { status: 500 }
    );
  }
}
