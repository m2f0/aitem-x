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
      if (child.material instanceof THREE.MeshStandardMaterial) return;
      const matName = (child.material as THREE.MeshBasicMaterial)?.name ?? "";
      const preset = FURNITURE_MATERIALS[matName];
      const base = preset ?? { color: undefined, roughness: 0.7, metalness: 0.0 };
      const existing = Array.isArray(child.material) ? null : child.material as THREE.MeshBasicMaterial;
      child.material = new THREE.MeshStandardMaterial({
        color: base.color ?? existing?.color ?? '#cccccc',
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
