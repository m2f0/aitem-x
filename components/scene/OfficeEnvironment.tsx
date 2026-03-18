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
