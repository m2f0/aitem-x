# 3D Scene Overhaul — Clean Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Melhorar visualmente a cena 3D do AITeam com texturas reais Kenney, materiais PBR, half-walls, animações 3D dos agentes e foco de câmera ao clicar.

**Architecture:** Reescrita focada de 5 arquivos em `components/scene/` sem novos arquivos. Nenhuma mudança em `MainContent`, rotas ou CSS global. Ordem de implementação: ModelLoader (texturas) → DayNightLight (iluminação) → OfficeEnvironment (paredes) → AgentCharacter (comportamento 3D completo) → Scene3D (câmera focus + altura).

**Tech Stack:** React Three Fiber (`@react-three/fiber`), `@react-three/drei` (Html, OrbitControls), Three.js (OBJLoader, MTLLoader, MeshStandardMaterial), TypeScript, Next.js 15.

---

## Spec de referência

`docs/superpowers/specs/2026-03-18-3d-scene-overhaul-design.md`

---

## File Map

| Arquivo | Responsabilidade |
|---|---|
| `components/scene/ModelLoader.tsx` | Carrega OBJ+MTL, corrige texturas via `setResourcePath`, aplica `MeshStandardMaterial` em furniture, seta `castShadow` |
| `components/scene/DayNightLight.tsx` | Iluminação de estúdio: luz principal + hemisphere fill + rim light |
| `components/scene/OfficeEnvironment.tsx` | Layout 3D: piso base + pisos de zona coloridos + half-walls com vão de porta |
| `components/scene/AgentCharacter.tsx` | Comportamento 3D completo: billboard lookAt, idle pulse, thinking float, partículas, status ring, hover label |
| `components/scene/Scene3D.tsx` | Canvas R3F: altura 600px, CameraController para focus no clique |

---

## Task 1: ModelLoader — Texturas + Materiais PBR

**Files:**
- Modify: `components/scene/ModelLoader.tsx`

### Contexto

O `MTLLoader` atual não tem `setResourcePath`, então paths relativos como `Textures/texture-a.png` nos arquivos `.mtl` não resolvem. Os personagens ficam sem textura (cor branca) e o building sem `colormap.png`. Além disso, os móveis (furniture) usam apenas cores sólidas (`Kd`) sem roughness/metalness.

Os paths base no código usam `OBJ%20format` (URL-encoded). O `MTLLoader.setResourcePath` espera path de sistema de arquivos, não URL — por isso precisamos de `decodeURIComponent` antes.

A travessia de materiais deve acontecer **antes** de `scene.clone()` para que clones compartilhem os materiais já processados.

- [ ] **Step 1: Reescrever `ModelLoader.tsx`**

```tsx
"use client";

import { useLoader } from "@react-three/fiber";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import * as THREE from "three";
import type { Group } from "three";

const FURNITURE_BASE = "/models/kenney/furniture/Models/OBJ%20format";
const BUILDING_BASE = "/models/kenney/building/Models/OBJ%20format";
const CHARACTERS_BASE = "/models/kenney/characters/Models/OBJ%20format";

function getBasePath(modelType: "furniture" | "building" | "character") {
  if (modelType === "furniture") return FURNITURE_BASE;
  if (modelType === "character") return CHARACTERS_BASE;
  return BUILDING_BASE;
}

const FURNITURE_MATERIALS: Record<string, { color: string; roughness: number; metalness: number }> = {
  wood:        { color: "#c8a882", roughness: 0.8, metalness: 0.0 },
  metal:       { color: "#9ab4c8", roughness: 0.4, metalness: 0.6 },
  metalDark:   { color: "#7a94a8", roughness: 0.3, metalness: 0.7 },
  metalMedium: { color: "#8aa4b8", roughness: 0.35, metalness: 0.65 },
  carpet:      { color: "#6a7a8a", roughness: 1.0, metalness: 0.0 },
};

function applyMaterials(scene: Group, type: "furniture" | "building" | "character") {
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    if (type === "furniture") {
      const matName = (child.material as THREE.MeshBasicMaterial)?.name ?? "";
      const preset = FURNITURE_MATERIALS[matName];
      const base = preset ?? { color: undefined, roughness: 0.7, metalness: 0.0 };
      const existing = child.material as THREE.MeshBasicMaterial;
      child.material = new THREE.MeshStandardMaterial({
        color: base.color ?? (existing.color as THREE.Color),
        roughness: base.roughness,
        metalness: base.metalness,
      });
    }
  });
}

interface ModelProps {
  name: string;
  type: "furniture" | "building" | "character";
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  onClick?: () => void;
}

export function Model({ name, type, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, onClick }: ModelProps) {
  const base = getBasePath(type);
  const objUrl = `${base}/${name}.obj`;
  const mtlUrl = `${base}/${name}.mtl`;

  const materials = useLoader(MTLLoader, mtlUrl, (loader) => {
    loader.setResourcePath(decodeURIComponent(base) + "/");
  });

  const scene = useLoader(
    OBJLoader,
    objUrl,
    (loader: OBJLoader) => {
      materials.preload();
      loader.setMaterials(materials);
    }
  ) as Group;

  if (!scene) return null;

  // Aplicar materiais no original antes de clonar
  applyMaterials(scene, type);

  return (
    <group
      position={position}
      rotation={rotation}
      scale={scale}
      onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined}
    >
      <primitive object={scene.clone()} />
    </group>
  );
}
```

- [ ] **Step 2: Verificar que o app não quebra**

```bash
npm run lint
```
Esperado: sem erros de TypeScript/ESLint.

- [ ] **Step 3: Commit**

```bash
git add components/scene/ModelLoader.tsx
git commit -m "feat(3d): fix texture loading and add MeshStandardMaterial for furniture"
```

---

## Task 2: DayNightLight — Iluminação de Estúdio

**Files:**
- Modify: `components/scene/DayNightLight.tsx`

### Contexto

A iluminação atual tem só `ambientLight` + `directionalLight` principal. Adicionar `hemisphereLight` (fill com gradiente sky/ground) e um `directionalLight` fraco de trás (rim light). Ambos são adições ao JSX — a lógica de sincronização com `data-time` permanece igual.

- [ ] **Step 1: Adicionar hemisphere + rim light ao JSX**

Substituir o conteúdo do `return` de `DayNightLight.tsx`:

```tsx
return (
  <>
    <ambientLight ref={ambientRef} intensity={0.4} />
    <directionalLight
      ref={dirRef}
      position={[10, 15, 10]}
      intensity={1}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-far={50}
      shadow-camera-left={-15}
      shadow-camera-right={15}
      shadow-camera-top={15}
      shadow-camera-bottom={-15}
    />
    <hemisphereLight args={["#b0c4de", "#4a3f35", 0.4]} />
    <directionalLight position={[-8, 5, -5]} intensity={0.2} />
  </>
);
```

> **Nota:** `hemisphereLight` em R3F usa `args={[skyColor, groundColor, intensity]}` — não props individuais, pois mapeia para o construtor Three.js.

- [ ] **Step 2: Verificar lint**

```bash
npm run lint
```
Esperado: sem erros.

- [ ] **Step 3: Commit**

```bash
git add components/scene/DayNightLight.tsx
git commit -m "feat(3d): add hemisphere fill and rim light for studio lighting"
```

---

## Task 3: OfficeEnvironment — Half-walls + Pisos de Zona

**Files:**
- Modify: `components/scene/OfficeEnvironment.tsx`

### Contexto

Adicionar pisos coloridos por zona (office/conference/kitchen) e half-walls com vão de porta entre salas. Os pisos de zona ficam em `y=-0.005`, o piso base em `y=-0.01` para evitar z-fighting (delta de 0.005). Os tamanhos dos pisos de zona são calibrados para não se sobrepor.

As half-walls são compostas de 2 segmentos de `BoxGeometry` com vão de 1.5u para a porta.

- [ ] **Step 1: Reescrever `OfficeEnvironment.tsx`**

```tsx
"use client";

import { Suspense } from "react";
import { Model } from "./ModelLoader";

const SCALE = 2;
const WALL_COLOR = "#4a4a5a";
const WALL_MAT = <meshStandardMaterial color={WALL_COLOR} roughness={0.8} metalness={0.1} />;

interface OfficeEnvironmentProps {
  onEgg?: (eggId: string) => void;
}

export function OfficeEnvironment({ onEgg }: OfficeEnvironmentProps) {
  return (
    <Suspense fallback={null}>
      <group>
        {/* Piso base */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial color="#3a3a4a" roughness={1} />
        </mesh>

        {/* Piso Office (esquerda) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3, -0.005, 3]} receiveShadow>
          <planeGeometry args={[8, 8]} />
          <meshStandardMaterial color="#2a3a2e" roughness={1} />
        </mesh>

        {/* Piso Conference (centro) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 5]} receiveShadow>
          <planeGeometry args={[6, 6]} />
          <meshStandardMaterial color="#2a2a4a" roughness={1} />
        </mesh>

        {/* Piso Kitchen (direita) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4.5, -0.005, 3]} receiveShadow>
          <planeGeometry args={[7, 7]} />
          <meshStandardMaterial color="#3a2a2a" roughness={1} />
        </mesh>

        {/* Half-wall Office|Conference (x = -1.2) — 2 segmentos com vão de porta z=3.5..5.0 */}
        <mesh position={[-1.2, 0.6, 2.5]} receiveShadow castShadow>
          <boxGeometry args={[0.15, 1.2, 1.5]} />
          {WALL_MAT}
        </mesh>
        <mesh position={[-1.2, 0.6, 5.25]} receiveShadow castShadow>
          <boxGeometry args={[0.15, 1.2, 1.5]} />
          {WALL_MAT}
        </mesh>

        {/* Half-wall Conference|Kitchen (x = 2.5) — 2 segmentos com vão de porta z=3.5..5.0 */}
        <mesh position={[2.5, 0.6, 2.5]} receiveShadow castShadow>
          <boxGeometry args={[0.15, 1.2, 1.5]} />
          {WALL_MAT}
        </mesh>
        <mesh position={[2.5, 0.6, 5.25]} receiveShadow castShadow>
          <boxGeometry args={[0.15, 1.2, 1.5]} />
          {WALL_MAT}
        </mesh>

        {/* Conference Room */}
        <Model name="tableRound" type="furniture" position={[0, 0, 5]} scale={SCALE} />
        <Model name="chairRounded" type="furniture" position={[-1.2, 0, 5]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} />
        <Model name="chairRounded" type="furniture" position={[1.2, 0, 5]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} />

        {/* Office — desks, monitors, server */}
        <Model name="desk" type="furniture" position={[-4, 0, 2]} scale={SCALE} onClick={() => onEgg?.("desk")} />
        <Model name="desk" type="furniture" position={[-2, 0, 2]} scale={SCALE} onClick={() => onEgg?.("desk")} />
        <Model name="desk" type="furniture" position={[0, 0, 2]} scale={SCALE} onClick={() => onEgg?.("desk")} />
        <Model name="computerScreen" type="furniture" position={[-4, 0.5, 2]} scale={SCALE * 0.8} onClick={() => onEgg?.("monitor")} />
        <Model name="computerScreen" type="furniture" position={[-2, 0.5, 2]} scale={SCALE * 0.8} onClick={() => onEgg?.("monitor")} />
        <Model name="computerScreen" type="furniture" position={[0, 0.5, 2]} scale={SCALE * 0.8} onClick={() => onEgg?.("monitor")} />
        <Model name="chairDesk" type="furniture" position={[-3, 0, 2.5]} scale={SCALE} rotation={[0, Math.PI, 0]} />
        <Model name="cabinetTelevision" type="furniture" position={[-5, 0, 2]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} onClick={() => onEgg?.("server")} />

        {/* Kitchen */}
        <Model name="kitchenFridge" type="furniture" position={[5, 0, 2]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} onClick={() => onEgg?.("fridge")} />
        <Model name="kitchenCoffeeMachine" type="furniture" position={[4, 0.5, 2]} scale={SCALE * 0.6} onClick={() => onEgg?.("coffee")} />
        <Model name="kitchenBar" type="furniture" position={[3, 0, 2]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} onClick={() => onEgg?.("counter")} />
        <Model name="tableCoffee" type="furniture" position={[4, 0, 3]} scale={SCALE * 0.8} />
        <Model name="loungeChair" type="furniture" position={[5, 0, 3.5]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} />
      </group>
    </Suspense>
  );
}
```

- [ ] **Step 2: Verificar lint**

```bash
npm run lint
```
Esperado: sem erros.

- [ ] **Step 3: Commit**

```bash
git add components/scene/OfficeEnvironment.tsx
git commit -m "feat(3d): add zone floors and half-walls to office environment"
```

---

## Task 4: AgentCharacter — Full 3D Behavior

**Files:**
- Modify: `components/scene/AgentCharacter.tsx`

### Contexto

Reescrita completa para adicionar:
- **billboard lookAt**: personagem sempre de frente para a câmera (rotação Y calculada com `atan2`)
- **idle pulse**: escala Y oscila levemente quando o agente está ocioso (não thinking, não offline)
- **thinking float**: agente sobe/desce suavemente em Y + balanço leve em X (substitui rotação Y anterior)
- **partículas**: 5 esferas pequenas sobem acima da cabeça quando `isThinking`
- **status ring**: cilindro flat no chão, colorido por `agent.status`
- **hover label**: `<Html>` do Drei aparece ao passar o mouse, mostra nome + status

O `phaseOffset` usa a mesma lógica de hash de `getCharacterVariant` para que cada agente tenha fase idle diferente.

O `onFocusRequest` é chamado no `pointerDown` com a posição 3D atual do agente para que `Scene3D` possa mover a câmera.

- [ ] **Step 1: Reescrever `AgentCharacter.tsx`**

```tsx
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

interface AgentCharacterProps {
  agent: Agent;
  position: [number, number, number];
  isSelected?: boolean;
  isThinking?: boolean;
  isArriving?: boolean;
  onClick?: (agent: Agent, clientX: number, clientY: number, ctrlKey: boolean) => void;
  onFocusRequest?: (pos: THREE.Vector3) => void;
}

export function AgentCharacter({
  agent,
  position,
  isSelected,
  isThinking,
  isArriving,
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
      // Float: sobe e desce + leve balanço
      groupRef.current.position.y = currentPos.current.y + Math.sin(t * 2.0) * 0.15;
      groupRef.current.rotation.x = Math.sin(t * 1.5) * 0.05;

      // Partículas: subir e resetar (usa delta para frame-rate independent)
      particleYs.current = particleYs.current.map((y, i) => {
        const next = y + delta * (0.3 + i * 0.08);
        return next > 1.8 ? 0.8 + i * 0.07 : next;
      });
    } else {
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

  return (
    <group
      ref={groupRef}
      onPointerDown={onClick ? handlePointerDown : undefined}
      onPointerOver={(e) => { e.stopPropagation(); setIsHovered(true); }}
      onPointerOut={() => setIsHovered(false)}
    >
      {/* Status ring no chão */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.45, 0.45, 0.04, 16]} />
        <meshStandardMaterial color={statusColor} roughness={0.4} metalness={0.3} emissive={statusColor} emissiveIntensity={0.2} />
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

      {/* Indicador de seleção */}
      {isSelected && !isThinking && (
        <mesh position={[0, 1.4, 0]}>
          <sphereGeometry args={[0.12, 8, 8]} />
          <meshBasicMaterial color="#00ff88" transparent opacity={0.9} />
        </mesh>
      )}

      {/* Partículas (thinking) */}
      {isThinking && PARTICLE_OFFSETS.map((offset, i) => (
        <mesh key={i} position={[offset[0], particleYs.current[i], offset[1]]}>
          <sphereGeometry args={[0.04, 6, 6]} />
          <meshBasicMaterial color="#f39c12" transparent opacity={0.85} />
        </mesh>
      ))}

      {/* Hover label */}
      {isHovered && (
        <Html center distanceFactor={8} position={[0, 1.8, 0]}>
          <div
            style={{
              background: "rgba(0,0,0,0.72)",
              color: "#eee",
              fontFamily: "monospace",
              fontSize: "11px",
              padding: "3px 8px",
              borderRadius: "4px",
              whiteSpace: "nowrap",
              pointerEvents: "none",
              userSelect: "none",
            }}
          >
            {agent.name} · {agent.status}
          </div>
        </Html>
      )}
    </group>
  );
}
```

- [ ] **Step 2: Verificar lint**

```bash
npm run lint
```
Esperado: sem erros de TypeScript/ESLint.

- [ ] **Step 3: Commit**

```bash
git add components/scene/AgentCharacter.tsx
git commit -m "feat(3d): add billboard lookAt, idle pulse, float thinking, particles, status ring and hover label"
```

---

## Task 5: Scene3D — Altura 600px + Camera Focus

**Files:**
- Modify: `components/scene/Scene3D.tsx`

### Contexto

Dois objetivos:
1. Aumentar altura de 400px para 600px
2. Adicionar `CameraController` — componente interno ao `<Canvas>` que usa `useFrame` para interpolar o `target` do `OrbitControls` até a posição do agente clicado. O `useFrame` **não pode ficar fora do Canvas** — por isso o componente interno.

O tipo `OrbitControlsImpl` é importado de `three/examples/jsm/controls/OrbitControls.js` (mesmo padrão de `OBJLoader.js` e `MTLLoader.js` já usados no projeto).

O `onStart` do `OrbitControls` zera o `focusTarget` para que o drag do usuário não lute com o lerp em andamento.

- [ ] **Step 1: Reescrever `Scene3D.tsx`**

```tsx
"use client";

import { Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three/examples/jsm/controls/OrbitControls.js";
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
                isArriving={arrivingIds.has(agent.id)}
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
```

- [ ] **Step 2: Verificar lint + build**

```bash
npm run lint && npm run build
```
Esperado: sem erros. Build completo.

- [ ] **Step 3: Commit final**

```bash
git add components/scene/Scene3D.tsx
git commit -m "feat(3d): add CameraController focus-on-click and increase canvas height to 600px"
```

---

## Task 6: Verificação Visual

**Files:** nenhum

- [ ] **Step 1: Subir o dev server**

```bash
npm run dev
```

- [ ] **Step 2: Abrir http://localhost:3000 e alternar para modo 3D**

Verificar visualmente:
- [ ] Personagens têm textura (não são brancos/sem textura)
- [ ] Móveis têm materiais PBR (madeira warm, metal com reflexo)
- [ ] Três pisos coloridos por zona visíveis
- [ ] Half-walls com vão de porta entre as salas
- [ ] Personagens sempre de frente para a câmera ao orbitar
- [ ] Agentes ociosos com leve pulsação (escala Y)
- [ ] Agente em `thinking` sobe e desce + partículas laranja
- [ ] Anel colorido no chão de cada agente (verde/laranja/cinza)
- [ ] Hover sobre agente mostra label com nome e status
- [ ] Clicar num agente centraliza a câmera nele
- [ ] Drag da câmera cancela o focus em andamento
- [ ] Cena tem 600px de altura

- [ ] **Step 3: Commit (somente se houver ajustes finos feitos durante verificação)**

```bash
git add components/scene/
git commit -m "fix(3d): visual adjustments after manual verification"
```

> Se nenhum arquivo foi alterado durante a verificação, pule este commit.
