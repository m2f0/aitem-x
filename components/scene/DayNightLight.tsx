"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { AmbientLight, DirectionalLight } from "three";

const LIGHT_CONFIG: Record<string, { ambient: number; directional: number }> = {
  morning: { ambient: 0.5, directional: 1.1 },
  afternoon: { ambient: 0.4, directional: 1 },
  evening: { ambient: 0.35, directional: 0.9 },
  night: { ambient: 0.25, directional: 0.6 },
};

export function DayNightLight() {
  const ambientRef = useRef<AmbientLight>(null);
  const dirRef = useRef<DirectionalLight>(null);

  useFrame(() => {
    const tod = (document.documentElement.getAttribute("data-time") as keyof typeof LIGHT_CONFIG) ?? "afternoon";
    const config = LIGHT_CONFIG[tod] ?? LIGHT_CONFIG.afternoon;
    if (ambientRef.current) ambientRef.current.intensity = config.ambient;
    if (dirRef.current) dirRef.current.intensity = config.directional;
  });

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
}
