import { AcpClient, type AcpConfigOption } from "./acp-client";

interface AcpSession {
  sessionId: string;
  agentId: string;
  createdAt: number;
  currentModel?: string;
}

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 min

class AcpManager {
  private client: AcpClient | null = null;
  private sessions = new Map<string, AcpSession>();
  private startingPromise: Promise<void> | null = null;
  private cachedModels: AcpConfigOption | null = null;

  async getClient(): Promise<AcpClient> {
    if (this.client?.isAlive) return this.client;

    if (this.startingPromise) {
      await this.startingPromise;
      if (this.client?.isAlive) return this.client;
    }

    this.startingPromise = this.createClient();
    try {
      await this.startingPromise;
    } finally {
      this.startingPromise = null;
    }

    return this.client!;
  }

  private async createClient(): Promise<void> {
    if (this.client) {
      await this.client.close().catch(() => {});
    }
    this.sessions.clear();
    this.cachedModels = null;

    const client = new AcpClient();
    await client.start();
    this.client = client;
  }

  async discoverModels(): Promise<AcpConfigOption | null> {
    if (this.cachedModels) return this.cachedModels;

    const client = await this.getClient();
    const cwd = process.cwd();
    const result = await client.createSession(cwd, "ask");

    const modelOption = result.configOptions?.find(
      (opt) => opt.category === "model" || opt.id === "model"
    );

    if (modelOption) {
      this.cachedModels = modelOption;
    }

    this.sessions.set("__discovery__", {
      sessionId: result.sessionId,
      agentId: "__discovery__",
      createdAt: Date.now(),
    });

    return modelOption ?? null;
  }

  getCachedModels(): AcpConfigOption | null {
    return this.cachedModels;
  }

  async getOrCreateSession(
    agentId: string,
    cwd: string,
    desiredModel?: string,
  ): Promise<string> {
    const existing = this.sessions.get(agentId);
    if (existing && Date.now() - existing.createdAt < SESSION_TTL_MS) {
      if (desiredModel && existing.currentModel !== desiredModel) {
        const client = await this.getClient();
        const updated = await client.setConfigOption(
          existing.sessionId,
          "model",
          desiredModel,
        );
        const modelOpt = updated.find(
          (opt) => opt.category === "model" || opt.id === "model"
        );
        existing.currentModel = modelOpt?.currentValue ?? desiredModel;
        if (modelOpt) this.cachedModels = modelOpt;
      }
      return existing.sessionId;
    }

    const client = await this.getClient();
    const result = await client.createSession(cwd, "ask");

    const modelOption = result.configOptions?.find(
      (opt) => opt.category === "model" || opt.id === "model"
    );
    if (modelOption) this.cachedModels = modelOption;

    let currentModel = modelOption?.currentValue;

    if (desiredModel && currentModel !== desiredModel) {
      const updated = await client.setConfigOption(
        result.sessionId,
        "model",
        desiredModel,
      );
      const updatedModelOpt = updated.find(
        (opt) => opt.category === "model" || opt.id === "model"
      );
      currentModel = updatedModelOpt?.currentValue ?? desiredModel;
      if (updatedModelOpt) this.cachedModels = updatedModelOpt;
    }

    this.sessions.set(agentId, {
      sessionId: result.sessionId,
      agentId,
      createdAt: Date.now(),
      currentModel,
    });

    return result.sessionId;
  }

  clearSession(agentId: string): void {
    this.sessions.delete(agentId);
  }

  async shutdown(): Promise<void> {
    if (this.client) {
      await this.client.close().catch(() => {});
      this.client = null;
    }
    this.sessions.clear();
    this.cachedModels = null;
  }
}

export const acpManager = new AcpManager();
