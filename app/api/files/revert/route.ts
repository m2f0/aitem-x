import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const WORKSPACE = process.cwd();

export async function POST(req: NextRequest) {
  try {
    const { filePath, originalContent } = (await req.json()) as {
      filePath?: string;
      originalContent?: string;
    };

    if (!filePath || typeof filePath !== "string") {
      return NextResponse.json({ error: "filePath is required" }, { status: 400 });
    }
    if (typeof originalContent !== "string") {
      return NextResponse.json({ error: "originalContent is required" }, { status: 400 });
    }

    const resolved = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(WORKSPACE, filePath);

    const relative = path.relative(WORKSPACE, resolved);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      return NextResponse.json({ error: "path traversal not allowed" }, { status: 403 });
    }

    if (originalContent === "") {
      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    } else {
      const dir = path.dirname(resolved);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(resolved, originalContent, "utf-8");
    }

    return NextResponse.json({ reverted: true, filePath });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
