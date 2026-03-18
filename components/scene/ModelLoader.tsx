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

// --- Procedural canvas textures para móveis ---

const TEX_CACHE = new Map<string, THREE.CanvasTexture>();

// Incrementado cada vez que o Canvas desmonta — permite detectar materiais stale
let contextVersion = 0;

// Chamado quando o Canvas desmonta — garante que no próximo mount as texturas
// sejam recriadas para o novo WebGL context (o contexto antigo foi destruído)
export function clearTextureCache() {
  TEX_CACHE.clear();
  contextVersion++;
}

function getTexture(name: string, create: () => THREE.CanvasTexture): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (!TEX_CACHE.has(name)) TEX_CACHE.set(name, create());
  return TEX_CACHE.get(name)!;
}

function makeWoodTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#c8a882";
  ctx.fillRect(0, 0, S, S);
  let seed = 42;
  const rng = () => { seed = (seed * 1664525 + 1013904223) & 0xffffffff; return (seed >>> 0) / 4294967295; };
  for (let i = 0; i < 60; i++) {
    const y = (i / 60) * S;
    ctx.strokeStyle = i % 3 === 0 ? `rgba(90,55,20,0.15)` : `rgba(215,180,130,0.10)`;
    ctx.lineWidth = rng() * 1.5 + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y + (rng() - 0.5) * 6);
    ctx.quadraticCurveTo(S / 2, y + (rng() - 0.5) * 8, S, y + (rng() - 0.5) * 6);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

function makeMetalTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#9ab4c8";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 80; i++) {
    const y = (i / 80) * S;
    ctx.strokeStyle = i % 4 === 0 ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.05)";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

function makeCarpetTex(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#6a7a8a";
  ctx.fillRect(0, 0, S, S);
  const sz = 4;
  for (let y = 0; y < S; y += sz) {
    for (let x = 0; x < S; x += sz) {
      ctx.fillStyle = (Math.floor(x / sz) + Math.floor(y / sz)) % 2 === 0
        ? "rgba(255,255,255,0.07)"
        : "rgba(0,0,0,0.07)";
      ctx.fillRect(x, y, sz, sz);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

// Material name → preset PBR + texName
const FURNITURE_MATERIALS: Record<string, { color: string; roughness: number; metalness: number; texName: string }> = {
  wood:        { color: "#c8a882", roughness: 0.8, metalness: 0.0, texName: "wood" },
  woodDark:    { color: "#ad7440", roughness: 0.85, metalness: 0.0, texName: "wood" },
  metal:       { color: "#9ab4c8", roughness: 0.4, metalness: 0.6, texName: "metal" },
  metalDark:   { color: "#7a94a8", roughness: 0.3, metalness: 0.7, texName: "metal" },
  metalMedium: { color: "#8aa4b8", roughness: 0.35, metalness: 0.65, texName: "metal" },
  carpet:      { color: "#6a7a8a", roughness: 1.0, metalness: 0.0, texName: "carpet" },
  plant:       { color: "#2ed17a", roughness: 0.95, metalness: 0.0, texName: "" },
};

function applyMaterials(scene: Group, type: "furniture" | "building" | "character") {
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    if (type === "character") {
      // Pular se já processado para o contexto atual
      if (child.material instanceof THREE.MeshStandardMaterial &&
          child.userData.contextVersion === contextVersion) return;
      const phong = Array.isArray(child.material) ? null : child.material as THREE.MeshPhongMaterial;
      const map = phong?.map ?? null;
      // Kenney character atlases usam UV coords negativas em alguns vértices —
      // RepeatWrapping garante que a textura apareça corretamente em todos os personagens
      if (map) {
        map.wrapS = THREE.RepeatWrapping;
        map.wrapT = THREE.RepeatWrapping;
        map.needsUpdate = true;
      }
      child.material = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.9,
        metalness: 0.0,
      });
      child.userData.contextVersion = contextVersion;
      return;
    }

    if (type === "furniture") {
      // Pular se já processado para o contexto atual
      if (child.material instanceof THREE.MeshStandardMaterial &&
          child.userData.contextVersion === contextVersion) return;
      const matName = (Array.isArray(child.material) ? "" : (child.material as THREE.Material).name) ?? "";
      const preset = FURNITURE_MATERIALS[matName];
      const existing = Array.isArray(child.material) ? null : child.material as THREE.MeshBasicMaterial;

      let map: THREE.CanvasTexture | null = null;
      let color = preset?.color ?? existing?.color ?? "#cccccc";

      if (preset?.texName === "wood")   { map = getTexture("wood",   makeWoodTex);   color = "#ffffff"; }
      if (preset?.texName === "metal")  { map = getTexture("metal",  makeMetalTex);  color = "#ffffff"; }
      if (preset?.texName === "carpet") { map = getTexture("carpet", makeCarpetTex); color = "#ffffff"; }

      child.material = new THREE.MeshStandardMaterial({
        color,
        map,
        roughness: preset?.roughness ?? 0.7,
        metalness: preset?.metalness ?? 0.0,
      });
      child.userData.contextVersion = contextVersion;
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
