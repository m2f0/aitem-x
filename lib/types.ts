/**
 * AITeam Team Overview - Data Types
 */

export type AgentStatus = "working" | "idle" | "offline" | "in-meeting";

export type Location = "conference" | "office" | "kitchen" | "workspace";

export type BmadModule = "core" | "bmb" | "bmgd" | "bmm";

export interface Agent {
  id: string;
  name: string;
  displayName: string;
  status: AgentStatus;
  progress?: number;
  location: Location;
  workspaceId?: string;
  avatar: string;
  module: BmadModule;
  role: string;
  title: string;
  assignedWorkflows: string[];
  currentStory?: string;
}

export interface BmadAgent {
  name: string;
  displayName: string;
  title: string;
  icon: string;
  role: string;
  identity: string;
  communicationStyle: string;
  principles: string;
  module: BmadModule;
  path: string;
}

export interface BmadWorkflow {
  name: string;
  description: string;
  module: string;
  path: string;
  standalone: boolean;
}

export interface SprintStatus {
  generated: string;
  project: string;
  projectKey: string;
  trackingSystem: string;
  storyLocation: string;
  developmentStatus: Record<string, string>;
}

export interface BmadConfig {
  userName: string;
  communicationLanguage: string;
  documentOutputLanguage: string;
  outputFolder: string;
  projectName: string;
  version: string;
}

export interface ChatRoom {
  id: string;
  name: string;
  agentIds: string[];
  createdAt: string;
}

export interface SessionState {
  activeWorkflow: string | null;
  workflowLabel: string;
  participants: string[];
  location: Location;
  startedAt: string;
  startedBy: string;
}
