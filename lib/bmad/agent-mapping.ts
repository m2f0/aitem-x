import type { Agent, BmadAgent, BmadModule, Location, SessionState, SprintStatus } from "../types";

const AGENT_WORKFLOW_MAP: Record<string, string[]> = {
  "bmad-master": ["party-mode", "brainstorming"],
  analyst: ["product-brief", "research", "domain-research"],
  pm: ["prd", "create-epics-and-stories"],
  architect: ["architecture", "tech-spec"],
  "ux-designer": ["create-ux-design"],
  sm: ["sprint-planning", "create-story", "story-context", "story-ready", "epic-tech-context", "code-review", "correct-course", "story-done"],
  dev: ["dev-story"],
  tea: ["test-design", "test-review", "framework", "nfr-assess"],
  "tech-writer": ["document-project"],
  "bmad-builder": ["create-module", "create-agent", "create-workflow", "edit-agent", "edit-module", "edit-workflow"],
  "game-architect": ["game-architecture"],
  "game-designer": ["brainstorm-game", "game-brief", "gdd", "narrative"],
  "game-dev": ["dev-story"],
  "game-scrum-master": ["sprint-planning", "create-story"],
};

const AGENT_DEFAULT_LOCATIONS: Record<string, Location> = {
  "bmad-master": "workspace",
  analyst: "workspace",
  pm: "workspace",
  architect: "workspace",
  "ux-designer": "workspace",
  sm: "workspace",
  dev: "workspace",
  tea: "workspace",
  "tech-writer": "workspace",
  "bmad-builder": "workspace",
  "game-architect": "workspace",
  "game-designer": "workspace",
  "game-dev": "workspace",
  "game-scrum-master": "workspace",
};

export function mapAgentsToStatus(
  bmadAgents: BmadAgent[],
  sprint: SprintStatus,
  session?: SessionState | null
): Agent[] {
  const statuses = sprint.developmentStatus;

  const totalStories = Object.keys(statuses).filter(
    (k) => !k.startsWith("epic-") && !k.endsWith("-retrospective")
  );
  const doneStories = totalStories.filter((k) => statuses[k] === "done");
  const inProgressStories = totalStories.filter(
    (k) => statuses[k] === "in-progress"
  );

  const globalProgress =
    totalStories.length > 0
      ? Math.round((doneStories.length / totalStories.length) * 100)
      : 0;

  const hasActiveSession = session?.activeWorkflow != null;
  const sessionParticipants = new Set(session?.participants ?? []);
  const sessionLocation = session?.location ?? "conference";

  return bmadAgents.map((ba) => {
    const workflows = AGENT_WORKFLOW_MAP[ba.name] ?? [];
    let location = AGENT_DEFAULT_LOCATIONS[ba.name] ?? "workspace";

    if (hasActiveSession && sessionParticipants.has(ba.name)) {
      location = sessionLocation;
    }

    const isInSession = hasActiveSession && sessionParticipants.has(ba.name);
    const isWorking = inProgressStories.length > 0 && workflows.length > 0;
    const allDone = totalStories.length > 0 && doneStories.length === totalStories.length;

    let status: Agent["status"] = "idle";
    if (isInSession) status = "in-meeting";
    else if (isWorking) status = "working";
    if (allDone && !isInSession) status = "idle";

    const currentStory = inProgressStories.length > 0 ? inProgressStories[0] : undefined;

    return {
      id: ba.name,
      name: ba.name.toUpperCase().replace(/-/g, " "),
      displayName: ba.displayName,
      status,
      progress: status === "working" ? globalProgress : undefined,
      location,
      workspaceId: location === "workspace" ? ba.name : undefined,
      avatar: ba.icon,
      module: ba.module,
      role: ba.role,
      title: ba.title,
      assignedWorkflows: workflows,
      currentStory,
    };
  });
}
