"use client";

import { Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { OfficeEnvironment } from "./OfficeEnvironment";
import { AgentCharacter } from "./AgentCharacter";
import { DayNightLight } from "./DayNightLight";
import type { Agent } from "@/lib/types";

const SPAWN_POSITIONS: Record<string, [number, number, number][]> = {
  conference: [[0, 0, 5], [-0.8, 0, 5.5], [0.8, 0, 5.5], [0, 0, 6]],
  office: [[-4, 0, 2.5], [-2, 0, 2.5], [0, 0, 2.5], [-3, 0, 3]],
  kitchen: [[4, 0, 2.5], [5, 0, 3], [3.5, 0, 3.5]],
};

function getAgentPosition(location: string, index: number): [number, number, number] {
  const positions = SPAWN_POSITIONS[location];
  if (!positions) return [0, 0, 0];
  return positions[index % positions.length];
}

// Componente interno ao Canvas para poder usar useFrame
function CameraController({
  focusTarget,
  controlsRef,
}: {
  focusTarget: React.MutableRefObject<THREE.Vector3 | null>;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
}) {
  useFrame(() => {
    if (!controlsRef.current || !focusTarget.current) return;
    controlsRef.current.target.lerp(focusTarget.current, 0.08);
    if (controlsRef.current.target.distanceTo(focusTarget.current) < 0.05) {
      focusTarget.current = null;
    }
    controlsRef.current.update();
  });
  return null;
}

interface Scene3DProps {
  className?: string;
  agents?: Agent[];
  selectedIds?: Set<string>;
  thinkingIds?: Set<string>;
  arrivingIds?: Set<string>;
  onAgentClick3D?: (agent: Agent, clientX: number, clientY: number, ctrlKey: boolean) => void;
  onEgg?: (eggId: string) => void;
  session?: { activeWorkflow: string | null; workflowLabel: string } | null;
  clearWorkflow?: () => void;
}

export function Scene3D({
  className = "",
  agents = [],
  selectedIds = new Set(),
  thinkingIds = new Set(),
  arrivingIds = new Set(),
  onAgentClick3D,
  onEgg,
  session,
  clearWorkflow,
}: Scene3DProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const focusTargetRef = useRef<THREE.Vector3 | null>(null);

  const agentsByLocation = agents.reduce<Record<string, Agent[]>>((acc, a) => {
    if (a.location === "workspace") return acc;
    (acc[a.location] ??= []).push(a);
    return acc;
  }, {});

  const hasActiveWorkflow = session?.activeWorkflow != null;
  const conferenceCount = agentsByLocation.conference?.length ?? 0;

  return (
    <div
      className={`scene-3d ${className}`.trim()}
      style={{ width: "100%", height: "600px", minHeight: "600px" }}
    >
      {hasActiveWorkflow && (
        <div className="scene-3d__workflow-banner">
          <span className="scene-3d__workflow-icon">&#x1F389;</span>
          <span className="scene-3d__workflow-label">
            {session?.workflowLabel?.toUpperCase() ?? "WORKFLOW"} — {conferenceCount} AGENTS
          </span>
          {clearWorkflow && (
            <button
              type="button"
              className="scene-3d__workflow-end"
              onClick={clearWorkflow}
              title="End workflow"
            >
              &#215;
            </button>
          )}
        </div>
      )}
      <Canvas
        camera={{ position: [8, 6, 8], fov: 50 }}
        shadows
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={["#16161e"]} />
        <DayNightLight />
        <CameraController focusTarget={focusTargetRef} controlsRef={controlsRef} />
        <Suspense fallback={null}>
          <OfficeEnvironment onEgg={onEgg} />
          {Object.entries(agentsByLocation).map(([location, list]) =>
            list.map((agent, i) => (
              <AgentCharacter
                key={agent.id}
                agent={agent}
                position={getAgentPosition(location, i)}
                isSelected={selectedIds.has(agent.id)}
                isThinking={thinkingIds.has(agent.id)}
                onClick={onAgentClick3D}
                onFocusRequest={(pos) => { focusTargetRef.current = pos; }}
              />
            ))
          )}
        </Suspense>
        <OrbitControls
          ref={controlsRef}
          enablePan
          enableZoom
          minDistance={5}
          maxDistance={25}
          maxPolarAngle={Math.PI / 2 - 0.1}
          onStart={() => { focusTargetRef.current = null; }}
        />
      </Canvas>
    </div>
  );
}
