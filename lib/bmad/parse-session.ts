import fs from "fs";
import path from "path";
import type { SessionState } from "../types";

const SESSION_PATH = path.resolve(process.cwd(), "docs/session-state.json");

const DEFAULT_SESSION: SessionState = {
  activeWorkflow: null,
  workflowLabel: "",
  participants: [],
  location: "conference",
  startedAt: "",
  startedBy: "",
};

export function readSession(): SessionState {
  try {
    if (!fs.existsSync(SESSION_PATH)) return DEFAULT_SESSION;
    const content = fs.readFileSync(SESSION_PATH, "utf-8");
    const parsed = JSON.parse(content);
    return { ...DEFAULT_SESSION, ...parsed };
  } catch {
    return DEFAULT_SESSION;
  }
}

export function writeSession(session: SessionState): SessionState {
  fs.writeFileSync(SESSION_PATH, JSON.stringify(session, null, 2), "utf-8");
  notifyClients(session);
  return session;
}

export function clearSession(): SessionState {
  const empty = { ...DEFAULT_SESSION };
  fs.writeFileSync(SESSION_PATH, JSON.stringify(empty, null, 2), "utf-8");
  notifyClients(empty);
  return empty;
}

type SSEClient = (data: SessionState) => void;
const clients = new Set<SSEClient>();

export function addSSEClient(cb: SSEClient) {
  clients.add(cb);
  return () => clients.delete(cb);
}

function notifyClients(session: SessionState) {
  for (const cb of clients) {
    try { cb(session); } catch { /* client gone */ }
  }
}
