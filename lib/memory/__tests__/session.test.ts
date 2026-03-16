// lib/memory/__tests__/session.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import type { ConversationMessage } from "../types";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "session-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
});

afterEach(async () => {
  vi.resetModules();
  delete process.env.MEMORY_DIR_OVERRIDE;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const msgs: ConversationMessage[] = [
  { role: "user", text: "Olá" },
  { role: "agent", text: "Olá! Como posso ajudar?" },
];

describe("session", () => {
  it("checkpoint salva e recover retorna mensagens se < 2h", async () => {
    const { checkpoint, recover } = await import("../session");
    await checkpoint("architect", msgs, "chat-123");
    const result = await recover("architect");
    expect(result).not.toBeNull();
    expect(result!.messages).toHaveLength(2);
    expect(result!.chatId).toBe("chat-123");
  });

  it("recover retorna null se > 2h", async () => {
    const { recover } = await import("../session");
    const dir = path.join(tmpDir, ".vault", "checkpoints");
    fs.mkdirSync(dir, { recursive: true });
    const stale = { agentId: "dev", savedAt: Date.now() - 3 * 60 * 60 * 1000, messages: msgs };
    fs.writeFileSync(path.join(dir, "dev.json"), JSON.stringify(stale));
    const result = await recover("dev");
    expect(result).toBeNull();
  });

  it("recover retorna null se não existe checkpoint", async () => {
    const { recover } = await import("../session");
    const result = await recover("nonexistent");
    expect(result).toBeNull();
  });

  it("sleep salva handoff em handoffs.md", async () => {
    const { sleep } = await import("../session");
    await sleep("pm", msgs, "- Decisão sobre sprint\n- Tarefa pendente: PRD");
    const { readCategory } = await import("../vault");
    const entries = await readCategory("pm", "handoffs");
    expect(entries.length).toBe(1);
    expect(entries[0].content).toContain("Decisão sobre sprint");
  });

  it("checkpoint mantém apenas as últimas 50 mensagens", async () => {
    const { checkpoint, recover } = await import("../session");
    const messages: ConversationMessage[] = Array.from({ length: 60 }, (_, i) => ({
      role: "user" as const,
      text: `msg ${i}`,
    }));
    await checkpoint("pm", messages);
    const cp = await recover("pm");
    expect(cp?.messages).toHaveLength(50);
    expect(cp?.messages[0].text).toBe("msg 10"); // first of last 50
    expect(cp?.messages[49].text).toBe("msg 59"); // last message
  });

  it("checkpoint sobrescreve checkpoint anterior", async () => {
    const { checkpoint, recover } = await import("../session");
    await checkpoint("analyst", msgs);
    const newMsgs: ConversationMessage[] = [...msgs, { role: "user", text: "Segunda mensagem" }];
    await checkpoint("analyst", newMsgs);
    const result = await recover("analyst");
    expect(result!.messages).toHaveLength(3);
  });
});
