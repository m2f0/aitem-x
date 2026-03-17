"use client";

import { useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import * as THREE from "three";
import { Model } from "./ModelLoader";
import type { Agent } from "@/lib/types";

const CHARACTER_VARIANTS = ["character-a", "character-b", "character-c", "character-d", "character-e"];
const LERP_SPEED = 2;

function getCharacterVariant(agentId: string): string {
  let hash = 0;
  for (let i = 0; i < agentId.length; i++) {
    hash = (hash << 5) - hash + agentId.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % CHARACTER_VARIANTS.length;
  return CHARACTER_VARIANTS[idx];
}

interface AgentCharacterProps {
  agent: Agent;
  position: [number, number, number];
  isSelected?: boolean;
  isThinking?: boolean;
  isArriving?: boolean;
  onClick?: (agent: Agent, clientX: number, clientY: number, ctrlKey: boolean) => void;
}

export function AgentCharacter({ agent, position, isSelected, isThinking, isArriving, onClick }: AgentCharacterProps) {
  const groupRef = useRef<Group>(null);
  const variant = getCharacterVariant(agent.id);
  const currentPos = useRef(new THREE.Vector3(...position));
  const targetPos = useRef(new THREE.Vector3(...position));

  useEffect(() => {
    targetPos.current.set(...position);
  }, [position[0], position[1], position[2]]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    currentPos.current.lerp(targetPos.current, Math.min(1, delta * LERP_SPEED));
    groupRef.current.position.copy(currentPos.current);
    if (isThinking) {
      groupRef.current.rotation.y += delta * 0.5;
    } else if (!isArriving) {
      groupRef.current.rotation.y *= 0.95;
    }
  });

  const handlePointerDown = (e: { stopPropagation: () => void; clientX: number; clientY: number; ctrlKey: boolean }) => {
    e.stopPropagation();
    onClick?.(agent, e.clientX, e.clientY, e.ctrlKey);
  };

  return (
    <group ref={groupRef} onPointerDown={onClick ? handlePointerDown : undefined}>
      <Model
        name={variant}
        type="character"
        position={[0, 0, 0]}
        scale={0.8}
        rotation={[0, 0, 0]}
      />
      {(isSelected || isThinking) && (
        <mesh position={[0, 1.2, 0]}>
          <sphereGeometry args={[0.15, 8, 8]} />
          <meshBasicMaterial color={isThinking ? "#f39c12" : "#00ff88"} transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}
