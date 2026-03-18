"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import type { Group } from "three";
import * as THREE from "three";
import { Model } from "./ModelLoader";
import type { Agent } from "@/lib/types";

const CHARACTER_VARIANTS = ["character-a", "character-b", "character-c", "character-d", "character-e"];
const LERP_SPEED = 2;

// Posições X/Z base das partículas ao redor da cabeça
const PARTICLE_OFFSETS: [number, number][] = [
  [-0.2, 0.1],
  [0.2, -0.1],
  [0.0, 0.2],
  [-0.15, -0.2],
  [0.25, 0.15],
];

function getCharacterHash(agentId: string): number {
  let hash = 0;
  for (let i = 0; i < agentId.length; i++) {
    hash = (hash << 5) - hash + agentId.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getCharacterVariant(agentId: string): string {
  return CHARACTER_VARIANTS[getCharacterHash(agentId) % CHARACTER_VARIANTS.length];
}

function getPhaseOffset(agentId: string): number {
  // Converte hash para float em [0, 2π]
  return (getCharacterHash(agentId) % 628) / 100;
}

function getStatusColor(status: string): string {
  switch (status) {
    case "working": return "#f39c12";
    case "idle": return "#00c878";
    case "in-meeting": return "#3498db";
    default: return "#444444";
  }
}

// Cor do anel por módulo — identidade visual constante independente do status
function getModuleColor(module: string): string {
  switch (module) {
    case "core":  return "#9b59b6"; // roxo
    case "bmm":   return "#3498db"; // azul
    case "bmgd":  return "#e67e22"; // laranja
    case "bmb":   return "#2ecc71"; // verde
    default:      return "#555555";
  }
}

// Abreviação do nome para label permanente
function shortName(name: string): string {
  // Ex: "BMAD MASTER" → "MASTER", "GAME DESIGNER" → "DESIGNER"
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1].slice(0, 8);
}

interface AgentCharacterProps {
  agent: Agent;
  position: [number, number, number];
  isSelected?: boolean;
  isThinking?: boolean;
  onClick?: (agent: Agent, clientX: number, clientY: number, ctrlKey: boolean) => void;
  onFocusRequest?: (pos: THREE.Vector3) => void;
}

export function AgentCharacter({
  agent,
  position,
  isSelected,
  isThinking,
  onClick,
  onFocusRequest,
}: AgentCharacterProps) {
  const groupRef = useRef<Group>(null);
  const scaleRef = useRef<Group>(null);
  const [isHovered, setIsHovered] = useState(false);

  const variant = getCharacterVariant(agent.id);
  const phaseOffset = getPhaseOffset(agent.id);
  const currentPos = useRef(new THREE.Vector3(...position));
  const targetPos = useRef(new THREE.Vector3(...position));
  const particleYs = useRef(PARTICLE_OFFSETS.map((_, i) => 0.8 + i * 0.07));
  const particleRefs = useRef<(THREE.Mesh | null)[]>(PARTICLE_OFFSETS.map(() => null));
  const prevThinkingRef = useRef(false);

  useFrame(({ camera, clock }, delta) => {
    if (!groupRef.current) return;

    // Lerp de posição — usa o delta passado pelo useFrame (nunca clock.getDelta())
    targetPos.current.set(...position);
    currentPos.current.lerp(targetPos.current, Math.min(1, delta * LERP_SPEED));
    groupRef.current.position.copy(currentPos.current);

    // Billboard: sempre de frente para a câmera (rotação Y)
    groupRef.current.rotation.y = Math.atan2(
      camera.position.x - groupRef.current.position.x,
      camera.position.z - groupRef.current.position.z
    );

    const t = clock.elapsedTime;

    if (isThinking) {
      // Resetar partículas quando thinking inicia
      if (!prevThinkingRef.current) {
        particleYs.current = PARTICLE_OFFSETS.map((_, i) => 0.8 + i * 0.07);
      }
      prevThinkingRef.current = true;

      // Float: sobe e desce + leve balanço
      groupRef.current.position.y = currentPos.current.y + Math.sin(t * 2.0) * 0.15;
      groupRef.current.rotation.x = Math.sin(t * 1.5) * 0.05;

      // Partículas: subir e resetar (usa delta para frame-rate independent)
      particleYs.current = particleYs.current.map((y, i) => {
        const next = y + delta * (0.3 + i * 0.08);
        return next > 1.8 ? 0.8 + i * 0.07 : next;
      });
      // Atualizar posição das malhas diretamente (imperativo — sem re-render)
      particleYs.current.forEach((y, i) => {
        const mesh = particleRefs.current[i];
        if (mesh) {
          mesh.position.set(PARTICLE_OFFSETS[i][0], y, PARTICLE_OFFSETS[i][1]);
        }
      });
    } else {
      prevThinkingRef.current = false;
      groupRef.current.rotation.x = 0;

      // Idle pulse
      if (scaleRef.current && agent.status !== "offline") {
        scaleRef.current.scale.y = 1 + Math.sin(t * 0.8 + phaseOffset) * 0.015;
      }
    }
  });

  const handlePointerDown = (e: {
    stopPropagation: () => void;
    clientX: number;
    clientY: number;
    ctrlKey: boolean;
  }) => {
    e.stopPropagation();
    onClick?.(agent, e.clientX, e.clientY, e.ctrlKey);
    if (groupRef.current) {
      onFocusRequest?.(groupRef.current.position.clone());
    }
  };

  const statusColor = getStatusColor(agent.status);
  const moduleColor = getModuleColor(agent.module);
  const label = shortName(agent.name);

  return (
    <group
      ref={groupRef}
      onPointerDown={onClick ? handlePointerDown : undefined}
      onPointerOver={(e) => { e.stopPropagation(); setIsHovered(true); }}
      onPointerOut={() => setIsHovered(false)}
    >
      {/* Anel de módulo no chão — cor por módulo, emissive pulsado pelo status */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.45, 0.45, 0.04, 16]} />
        <meshStandardMaterial
          color={moduleColor}
          roughness={0.4}
          metalness={0.3}
          emissive={moduleColor}
          emissiveIntensity={agent.status === "working" ? 0.6 : agent.status === "in-meeting" ? 0.4 : 0.2}
        />
      </mesh>

      {/* Dot de status (pequeno, centralizado no anel) */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.02, 12]} />
        <meshBasicMaterial color={statusColor} />
      </mesh>

      {/* Modelo do personagem */}
      <group ref={scaleRef}>
        <Model
          name={variant}
          type="character"
          position={[0, 0, 0]}
          scale={0.8}
          rotation={[0, 0, 0]}
        />
      </group>

      {/* Label permanente — nome curto sempre visível */}
      {!isHovered && (
        <Html center distanceFactor={10} position={[0, 1.55, 0]}>
          <div
            style={{
              background: moduleColor + "cc",
              color: "#fff",
              fontFamily: "monospace",
              fontSize: "9px",
              fontWeight: "bold",
              padding: "1px 5px",
              borderRadius: "3px",
              whiteSpace: "nowrap",
              pointerEvents: "none",
              userSelect: "none",
              letterSpacing: "0.05em",
              textShadow: "0 1px 2px rgba(0,0,0,0.8)",
            }}
          >
            {label}
          </div>
        </Html>
      )}

      {/* Indicador de seleção */}
      {isSelected && !isThinking && (
        <mesh position={[0, 1.4, 0]}>
          <sphereGeometry args={[0.12, 8, 8]} />
          <meshBasicMaterial color="#00ff88" transparent opacity={0.9} />
        </mesh>
      )}

      {/* Partículas (thinking) */}
      {isThinking && PARTICLE_OFFSETS.map((offset, i) => (
        <mesh
          key={i}
          ref={(el) => { particleRefs.current[i] = el; }}
          position={[offset[0], particleYs.current[i], offset[1]]}
        >
          <sphereGeometry args={[0.04, 6, 6]} />
          <meshBasicMaterial color="#f39c12" transparent opacity={0.85} />
        </mesh>
      ))}

      {/* Hover label — detalhes completos */}
      {isHovered && (
        <Html center distanceFactor={8} position={[0, 1.8, 0]}>
          <div
            style={{
              background: "rgba(0,0,0,0.82)",
              color: "#eee",
              fontFamily: "monospace",
              fontSize: "11px",
              padding: "4px 9px",
              borderRadius: "4px",
              whiteSpace: "nowrap",
              pointerEvents: "none",
              userSelect: "none",
              borderLeft: `3px solid ${moduleColor}`,
            }}
          >
            <span style={{ color: moduleColor, fontWeight: "bold" }}>{agent.name}</span>
            <br />
            <span style={{ color: statusColor, fontSize: "9px" }}>● {agent.status}</span>
            {" · "}
            <span style={{ color: "#aaa", fontSize: "9px" }}>{agent.module.toUpperCase()}</span>
          </div>
        </Html>
      )}
    </group>
  );
}
