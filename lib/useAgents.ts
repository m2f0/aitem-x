"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { Agent, BmadWorkflow, SprintStatus, BmadConfig, SessionState } from "./types";

const POLL_INTERVAL_MS = 8000;

export interface DashboardData {
  agents: Agent[];
  workflows: BmadWorkflow[];
  sprint: SprintStatus | null;
  config: BmadConfig | null;
  session: SessionState | null;
  loading: boolean;
  error: string | null;
  updateSprint: (storyKey: string, status: string) => Promise<void>;
  activateWorkflow: (params: {
    activeWorkflow: string;
    workflowLabel?: string;
    participants: string[];
    location?: string;
    startedBy?: string;
  }) => Promise<void>;
  clearWorkflow: () => Promise<void>;
}

export function useDashboard(): DashboardData {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [workflows, setWorkflows] = useState<BmadWorkflow[]>([]);
  const [sprint, setSprint] = useState<SprintStatus | null>(null);
  const [config, setConfig] = useState<BmadConfig | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sseRef = useRef<EventSource | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [agentsRes, workflowsRes, sprintRes, configRes] = await Promise.all([
        fetch("/api/agents"),
        fetch("/api/workflows"),
        fetch("/api/sprint"),
        fetch("/api/config"),
      ]);

      if (agentsRes.ok) {
        const data = await agentsRes.json();
        setAgents(data.agents);
        if (data.session) setSession(data.session);
      }
      if (workflowsRes.ok) {
        const data = await workflowsRes.json();
        setWorkflows(data.workflows);
      }
      if (sprintRes.ok) {
        const data = await sprintRes.json();
        setSprint(data.sprint);
      }
      if (configRes.ok) {
        const data = await configRes.json();
        setConfig(data.config);
      }

      setError(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fetchAll]);

  useEffect(() => {
    const sse = new EventSource("/api/session/stream");
    sseRef.current = sse;

    sse.onmessage = (event) => {
      try {
        const data: SessionState = JSON.parse(event.data);
        setSession(data);
        fetchAll();
      } catch { /* ignore parse errors */ }
    };

    sse.onerror = () => {
      sse.close();
      setTimeout(() => {
        if (sseRef.current === sse) {
          sseRef.current = new EventSource("/api/session/stream");
        }
      }, 3000);
    };

    return () => {
      sse.close();
      sseRef.current = null;
    };
  }, [fetchAll]);

  const updateSprint = useCallback(
    async (storyKey: string, status: string) => {
      try {
        const res = await fetch("/api/sprint", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storyKey, status }),
        });
        if (res.ok) {
          const data = await res.json();
          setSprint(data.sprint);
          await fetchAll();
        }
      } catch (err) {
        setError(String(err));
      }
    },
    [fetchAll]
  );

  const activateWorkflow = useCallback(
    async (params: {
      activeWorkflow: string;
      workflowLabel?: string;
      participants: string[];
      location?: string;
      startedBy?: string;
    }) => {
      try {
        const res = await fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        if (res.ok) {
          const data = await res.json();
          setSession(data.session);
          await fetchAll();
        }
      } catch (err) {
        setError(String(err));
      }
    },
    [fetchAll]
  );

  const clearWorkflow = useCallback(async () => {
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear" }),
      });
      if (res.ok) {
        const data = await res.json();
        setSession(data.session);
        await fetchAll();
      }
    } catch (err) {
      setError(String(err));
    }
  }, [fetchAll]);

  return {
    agents, workflows, sprint, config, session,
    loading, error,
    updateSprint, activateWorkflow, clearWorkflow,
  };
}
