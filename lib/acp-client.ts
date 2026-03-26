import { spawn, type ChildProcess } from "child_process";
import readline from "readline";
import path from "path";
import os from "os";
import { discoverBmad } from "@/lib/bmad/discovery";
import { loadConfig } from "@/lib/aiteam-config";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface AcpConfigOptionValue {
  value: string;
  name: string;
  description?: string;
}

export interface AcpConfigOption {
  id: string;
  name: string;
  description?: string;
  category?: string;
  type: "select";
  currentValue: string;
  options: AcpConfigOptionValue[];
}

export interface AcpSessionResult {
  sessionId: string;
  configOptions?: AcpConfigOption[];
}

type NotificationHandler = (method: string, params: unknown) => void;
type SessionNotificationHandler = (method: string, params: unknown) => void;

interface PendingRequest {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const REQUEST_TIMEOUT_MS = 120_000;

export class AcpClient {
  private proc: ChildProcess | null = null;
  private rl: readline.Interface | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private notificationHandler: NotificationHandler | null = null;
  private sessionHandlers = new Map<string, SessionNotificationHandler>();
  private initialized = false;
  private _closed = false;

  get isAlive(): boolean {
    return this.proc !== null && !this._closed && this.proc.exitCode === null;
  }

  async start(): Promise<void> {
    if (this.proc) return;

    const discovery = discoverBmad(loadConfig().bmadRoot);
    if (!discovery.cursorCliFound) {
      throw new Error("Cursor Agent CLI not found");
    }

    const compileCache = process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA ?? "", "cursor-compile-cache")
      : path.join(os.homedir(), ".cursor-compile-cache");

    this.proc = spawn(
      discovery.cursorCliPath,
      [discovery.cursorCliIndexPath, "acp"],
      {
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          NODE_COMPILE_CACHE: compileCache,
        },
      }
    );

    this.proc.on("exit", (code) => {
      console.log(`[ACP] Process exited with code ${code}`);
      this._closed = true;
      for (const [, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(new Error(`ACP process exited (code ${code})`));
      }
      this.pending.clear();
    });

    this.proc.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString().trim();
      if (text) console.error(`[ACP stderr] ${text}`);
    });

    this.rl = readline.createInterface({ input: this.proc.stdout! });
    this.rl.on("line", (line) => this.handleLine(line));

    await this.send("initialize", {
      protocolVersion: 1,
      clientCapabilities: {
        fs: { readTextFile: false, writeTextFile: false },
        terminal: false,
      },
      clientInfo: { name: "aiteam-dashboard", version: "0.1.0" },
    });

    await this.send("authenticate", { methodId: "cursor_login" });
    this.initialized = true;
    console.log("[ACP] Client initialized and authenticated");
  }

  async close(): Promise<void> {
    this._closed = true;
    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }
    if (this.proc) {
      this.proc.stdin?.end();
      this.proc.kill("SIGTERM");
      this.proc = null;
    }
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error("ACP client closed"));
    }
    this.pending.clear();
    this.initialized = false;
  }

  onNotification(handler: NotificationHandler): void {
    this.notificationHandler = handler;
  }

  addSessionHandler(sessionId: string, handler: SessionNotificationHandler): void {
    this.sessionHandlers.set(sessionId, handler);
  }

  removeSessionHandler(sessionId: string): void {
    this.sessionHandlers.delete(sessionId);
  }

  async createSession(cwd: string, mode: "agent" | "plan" | "ask" = "ask"): Promise<AcpSessionResult> {
    if (!this.initialized) throw new Error("ACP client not initialized");
    const result = await this.send("session/new", { cwd, mode, mcpServers: [] }) as AcpSessionResult;
    return result;
  }

  async setConfigOption(sessionId: string, configId: string, value: string): Promise<AcpConfigOption[]> {
    if (!this.initialized) throw new Error("ACP client not initialized");
    const result = await this.send("session/set_config_option", {
      sessionId,
      configId,
      value,
    }) as { configOptions: AcpConfigOption[] };
    return result.configOptions ?? [];
  }

  async sendPrompt(sessionId: string, text: string): Promise<{ stopReason: string }> {
    if (!this.initialized) throw new Error("ACP client not initialized");
    const result = await this.send("session/prompt", {
      sessionId,
      prompt: [{ type: "text", text }],
    }, REQUEST_TIMEOUT_MS);
    return result as { stopReason: string };
  }

  async cancelPrompt(sessionId: string): Promise<void> {
    if (!this.initialized) return;
    await this.send("session/cancel", { sessionId }).catch(() => {});
  }

  respondToPermission(requestId: number, outcome: "allow-once" | "allow-always" | "reject-once"): void {
    this.respond(requestId, {
      outcome: { outcome: "selected", optionId: outcome },
    });
  }

  private send(method: string, params?: unknown, timeoutMs = 30_000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!this.proc?.stdin?.writable) {
        return reject(new Error("ACP stdin not writable"));
      }

      const id = this.nextId++;
      const msg: JsonRpcRequest = { jsonrpc: "2.0", id, method, params };

      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`ACP request timeout: ${method} (${timeoutMs}ms)`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      this.proc.stdin.write(JSON.stringify(msg) + "\n");
    });
  }

  private respond(id: number, result: unknown): void {
    if (!this.proc?.stdin?.writable) return;
    this.proc.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n"
    );
  }

  private handleLine(line: string): void {
    let msg: JsonRpcResponse;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }

    if (msg.id !== undefined && (msg.result !== undefined || msg.error)) {
      const waiter = this.pending.get(msg.id);
      if (!waiter) return;
      this.pending.delete(msg.id);
      clearTimeout(waiter.timer);
      if (msg.error) {
        waiter.reject(new Error(`ACP error [${msg.error.code}]: ${msg.error.message}`));
      } else {
        waiter.resolve(msg.result);
      }
      return;
    }

    if (msg.method === "session/request_permission" && msg.id !== undefined) {
      this.respondToPermission(msg.id, "allow-once");
      return;
    }

    if (msg.method) {
      const params = msg.params as Record<string, unknown> | undefined;
      const sessionId = params?.sessionId as string | undefined;

      if (sessionId && this.sessionHandlers.has(sessionId)) {
        this.sessionHandlers.get(sessionId)!(msg.method, msg.params);
      } else if (this.sessionHandlers.size === 1) {
        const [, handler] = [...this.sessionHandlers.entries()][0];
        handler(msg.method, msg.params);
      } else if (this.notificationHandler) {
        this.notificationHandler(msg.method, msg.params);
      } else if (this.sessionHandlers.size > 1) {
        console.warn(`[ACP] Notification without sessionId dropped (${this.sessionHandlers.size} concurrent sessions): ${msg.method}`);
      }
    }
  }
}
