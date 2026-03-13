import type { Agent } from "./types";

export const mockAgents: Agent[] = [
  { id: "bmad-master", name: "BMAD MASTER", displayName: "BMad Master", status: "idle", location: "conference", avatar: "🧙", module: "core", role: "Orchestrator", title: "BMad Master Executor", assignedWorkflows: ["party-mode", "brainstorming"] },
  { id: "analyst", name: "ANALYST", displayName: "Business Analyst", status: "idle", location: "workspace", workspaceId: "analyst", avatar: "📊", module: "bmm", role: "Business Analyst", title: "Business Analyst", assignedWorkflows: ["product-brief", "research"] },
  { id: "pm", name: "PM", displayName: "Product Manager", status: "idle", location: "office", avatar: "📋", module: "bmm", role: "Product Manager", title: "Product Manager", assignedWorkflows: ["prd"] },
];
