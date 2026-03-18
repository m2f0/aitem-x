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
  conference: [
    [1.5, 0, 3],   [-0.5, 0, 5.5], [1.5, 0, 5.5], [3.5, 0, 5.5],
    [0.5, 0, 8.5], [2.5, 0, 8.5],
  ],
  office: [
    [-12, 0, 3.2], [-9, 0, 3.2], [-6, 0, 3.2], [-3.5, 0, 3.2],
    [-11, 0, 7], [-8, 0, 7], [-5, 0, 7],
    [-11, 0, 10], [-8, 0, 10], [-5, 0, 10],
  ],
  kitchen: [
    [7, 0, 3.5], [10, 0, 3.5], [12, 0, 4],
    [7.5, 0, 7], [10, 0, 7],   [12, 0, 8],
  ],
  // Fileira 1 (z=15.5) e Fileira 2 (z=21) — cubículos individuais
  workspace: [
    [-8, 0, 15.5], [0, 0, 15.5], [8, 0, 15.5],
    [-8, 0, 21],   [0, 0, 21],   [8, 0, 21],
  ],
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
  onAgentClick3D,
  onEgg,
  session,
  clearWorkflow,
}: Scene3DProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const focusTargetRef = useRef<THREE.Vector3 | null>(null);

  const agentsByLocation = agents.reduce<Record<string, Agent[]>>((acc, a) => {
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
        camera={{ position: [22, 16, 22], fov: 55 }}
        shadows={{ type: THREE.PCFShadowMap }}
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
          target={[0, 0, 6]}
          enablePan
          enableZoom
          minDistance={5}
          maxDistance={50}
          maxPolarAngle={Math.PI / 2 - 0.1}
          onStart={() => { focusTargetRef.current = null; }}
        />
      </Canvas>
    </div>
  );
}
