"use client";

import { useLoader } from "@react-three/fiber";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import type { Group } from "three";

const FURNITURE_BASE = "/models/kenney/furniture/Models/OBJ%20format";
const BUILDING_BASE = "/models/kenney/building/Models/OBJ%20format";
const CHARACTERS_BASE = "/models/kenney/characters/Models/OBJ%20format";

function getBasePath(modelType: "furniture" | "building" | "character") {
  if (modelType === "furniture") return FURNITURE_BASE;
  if (modelType === "character") return CHARACTERS_BASE;
  return BUILDING_BASE;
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

  const materials = useLoader(MTLLoader, mtlUrl);
  const scene = useLoader(
    OBJLoader,
    objUrl,
    (loader: OBJLoader) => {
      materials.preload();
      loader.setMaterials(materials);
    }
  ) as Group;

  if (!scene) return null;

  return (
    <group position={position} rotation={rotation} scale={scale} onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined}>
      <primitive object={scene.clone()} />
    </group>
  );
}
