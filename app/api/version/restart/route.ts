import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import os from "os";

export const dynamic = "force-dynamic";

function isLocalhost(req: NextRequest): boolean {
  const fwd = req.headers.get("x-forwarded-for") || "";
  const real = req.headers.get("x-real-ip") || "";
  if (fwd && !/^(127\.|::1|localhost)/.test(fwd.split(",")[0].trim()))
    return false;
  if (real && !/^(127\.|::1|localhost)/.test(real)) return false;
  return true;
}

export async function POST(req: NextRequest) {
  if (!isLocalhost(req)) {
    return NextResponse.json(
      { error: "Forbidden: localhost only" },
      { status: 403 },
    );
  }

  const cwd = process.cwd();
  const pid = process.pid;
  const platform = os.platform();
  const shell = platform === "darwin" ? "/bin/zsh" : "/bin/bash";

  const child = spawn(
    shell,
    ["-c", `sleep 1 && kill ${pid} 2>/dev/null; cd "${cwd}" && npm run dev`],
    { detached: true, stdio: "ignore", cwd },
  );
  child.unref();

  return NextResponse.json({ ok: true, restarting: true, pid });
}
