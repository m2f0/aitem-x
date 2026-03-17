"use client";

import { Suspense } from "react";
import { Model } from "./ModelLoader";

const SCALE = 2;

interface OfficeEnvironmentProps {
  onEgg?: (eggId: string) => void;
}

export function OfficeEnvironment({ onEgg }: OfficeEnvironmentProps) {
  return (
    <Suspense fallback={null}>
      <group position={[0, 0, 0]}>
        {/* Floor - simple plane as base; building floor.obj may have different scale */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial color="#3a3a4a" />
        </mesh>

        {/* Conference Room - center, table and chairs */}
        <Model name="tableRound" type="furniture" position={[0, 0, 5]} scale={SCALE} rotation={[0, 0, 0]} />
        <Model name="chairRounded" type="furniture" position={[-1.2, 0, 5]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} />
        <Model name="chairRounded" type="furniture" position={[1.2, 0, 5]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} />

        {/* Jarvis Office - left, desk with monitors and server */}
        <Model name="desk" type="furniture" position={[-4, 0, 2]} scale={SCALE} rotation={[0, 0, 0]} onClick={() => onEgg?.("desk")} />
        <Model name="desk" type="furniture" position={[-2, 0, 2]} scale={SCALE} rotation={[0, 0, 0]} onClick={() => onEgg?.("desk")} />
        <Model name="desk" type="furniture" position={[0, 0, 2]} scale={SCALE} rotation={[0, 0, 0]} onClick={() => onEgg?.("desk")} />
        <Model name="computerScreen" type="furniture" position={[-4, 0.5, 2]} scale={SCALE * 0.8} onClick={() => onEgg?.("monitor")} />
        <Model name="computerScreen" type="furniture" position={[-2, 0.5, 2]} scale={SCALE * 0.8} onClick={() => onEgg?.("monitor")} />
        <Model name="computerScreen" type="furniture" position={[0, 0.5, 2]} scale={SCALE * 0.8} onClick={() => onEgg?.("monitor")} />
        <Model name="chairDesk" type="furniture" position={[-3, 0, 2.5]} scale={SCALE} rotation={[0, Math.PI, 0]} />
        <Model name="cabinetTelevision" type="furniture" position={[-5, 0, 2]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} onClick={() => onEgg?.("server")} />

        {/* Kitchen - right */}
        <Model name="kitchenFridge" type="furniture" position={[5, 0, 2]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} onClick={() => onEgg?.("fridge")} />
        <Model name="kitchenCoffeeMachine" type="furniture" position={[4, 0.5, 2]} scale={SCALE * 0.6} onClick={() => onEgg?.("coffee")} />
        <Model name="kitchenBar" type="furniture" position={[3, 0, 2]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} onClick={() => onEgg?.("counter")} />
        <Model name="tableCoffee" type="furniture" position={[4, 0, 3]} scale={SCALE * 0.8} />
        <Model name="loungeChair" type="furniture" position={[5, 0, 3.5]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} />
      </group>
    </Suspense>
  );
}
