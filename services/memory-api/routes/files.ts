import { Router } from "express";
import fs from "fs";
import path from "path";

const WORKSPACE = process.cwd();

export const filesRouter = Router();

filesRouter.post("/revert", (req, res) => {
  try {
    const { filePath, originalContent } = req.body as {
      filePath?: string;
      originalContent?: string;
    };

    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ error: "filePath is required" });
    }
    if (typeof originalContent !== "string") {
      return res.status(400).json({ error: "originalContent is required" });
    }

    const resolved = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(WORKSPACE, filePath);

    const relative = path.relative(WORKSPACE, resolved);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      return res.status(403).json({ error: "path traversal not allowed" });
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

    res.json({ reverted: true, filePath });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: msg });
  }
});
