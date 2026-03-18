"use client";

import { useMemo, useEffect } from "react";
import { Suspense } from "react";
import { Model, clearTextureCache } from "./ModelLoader";
import * as THREE from "three";

const SCALE = 2;

function makeTileTex(base: string, line: string, tiles = 8): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  const step = S / tiles;
  for (let i = 0; i <= tiles; i++) {
    const p = Math.round(i * step);
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  return t;
}

function makeWallTex(base: string, panel: string): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = panel;
  ctx.lineWidth = 2;
  const cols = 6;
  for (let i = 1; i < cols; i++) {
    const x = (i / cols) * S;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, S); ctx.stroke();
  }
  const rows = 4;
  for (let i = 1; i < rows; i++) {
    const y = (i / rows) * S;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

interface OfficeEnvironmentProps {
  onEgg?: (eggId: string) => void;
}

export function OfficeEnvironment({ onEgg }: OfficeEnvironmentProps) {
  // useMemo cria texturas sincronamente — disponíveis no primeiro render, sem flash
  // Recriadas a cada mount (nova instância de componente = novo contexto WebGL)
  const tex = useMemo(() => ({
    office:    makeTileTex("#2a3a2e", "#5a8a5e"),
    conf:      makeTileTex("#2a2a4a", "#5a5a8a"),
    kitchen:   makeTileTex("#3a2a2a", "#7a4a4a"),
    base:      makeTileTex("#1e1e2e", "#3a3a4e"),
    wall:      makeWallTex("#ddd8cc", "#b8b0a0"),
    workspace: makeTileTex("#252535", "#3a3a50"),
  }), []);

  useEffect(() => {
    return () => {
      // Quando Canvas desmonta, limpar cache de texturas dos modelos 3D
      clearTextureCache();
    };
  }, []);

  const wallMat = (_color: string) => (
    <meshStandardMaterial color="#ffffff" map={tex.wall ?? null} roughness={0.9} metalness={0.0} emissive="#ded9ce" emissiveIntensity={0.15} />
  );

  return (
    <Suspense fallback={null}>
      <group>
        {/* === PISOS === */}
        {/* Base */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 6]} receiveShadow>
          <planeGeometry args={[50, 24]} />
          <meshStandardMaterial color={tex.base ? "#ffffff" : "#1e1e2e"} map={tex.base} roughness={1} />
        </mesh>

        {/* Office (x -13..-2, z 0..12) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-7.5, -0.005, 6]} receiveShadow>
          <planeGeometry args={[11, 12]} />
          <meshStandardMaterial color={tex.office ? "#ffffff" : "#2a3a2e"} map={tex.office} roughness={1} />
        </mesh>

        {/* Conference (x -2..5, z 0..12) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.5, -0.005, 6]} receiveShadow>
          <planeGeometry args={[7, 12]} />
          <meshStandardMaterial color={tex.conf ? "#ffffff" : "#2a2a4a"} map={tex.conf} roughness={1} />
        </mesh>

        {/* Kitchen (x 5..13, z 0..12) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9, -0.005, 6]} receiveShadow>
          <planeGeometry args={[8, 12]} />
          <meshStandardMaterial color={tex.kitchen ? "#ffffff" : "#3a2a2a"} map={tex.kitchen} roughness={1} />
        </mesh>

        {/* === HALF-WALLS — Office|Conference (x=-2), door gap z=5..7 === */}
        <mesh position={[-2, 0.75, 2.5]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 1.5, 5]} />
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[-2, 0.75, 9.5]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 1.5, 5]} />
          {wallMat("#4a4a5e")}
        </mesh>

        {/* Conference|Kitchen (x=5), door gap z=5..7 */}
        <mesh position={[5, 0.75, 2.5]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 1.5, 5]} />
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[5, 0.75, 9.5]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 1.5, 5]} />
          {wallMat("#4a4a5e")}
        </mesh>

        {/* === OFFICE FURNITURE (x -13..-2, z 0..12) === */}
        {/* 4 workstations: parede z=0 | cadeira z=2 | agente z=3.2 | mesa z=5 */}
        <Model name="desk" type="furniture" position={[-12, 0, 5]} scale={SCALE} rotation={[0, Math.PI, 0]} onClick={() => onEgg?.("desk")} />
        <Model name="computerScreen" type="furniture" position={[-12, 0.5, 5]} scale={SCALE * 0.8} rotation={[0, Math.PI, 0]} />
        <Model name="chairDesk" type="furniture" position={[-12, 0, 2]} scale={SCALE} rotation={[0, Math.PI, 0]} />

        <Model name="desk" type="furniture" position={[-9, 0, 5]} scale={SCALE} rotation={[0, Math.PI, 0]} onClick={() => onEgg?.("desk")} />
        <Model name="computerScreen" type="furniture" position={[-9, 0.5, 5]} scale={SCALE * 0.8} rotation={[0, Math.PI, 0]} />
        <Model name="chairDesk" type="furniture" position={[-9, 0, 2]} scale={SCALE} rotation={[0, Math.PI, 0]} />

        <Model name="desk" type="furniture" position={[-6, 0, 5]} scale={SCALE} rotation={[0, Math.PI, 0]} onClick={() => onEgg?.("desk")} />
        <Model name="computerScreen" type="furniture" position={[-6, 0.5, 5]} scale={SCALE * 0.8} rotation={[0, Math.PI, 0]} />
        <Model name="chairDesk" type="furniture" position={[-6, 0, 2]} scale={SCALE} rotation={[0, Math.PI, 0]} />

        <Model name="desk" type="furniture" position={[-3.5, 0, 5]} scale={SCALE} rotation={[0, Math.PI, 0]} onClick={() => onEgg?.("desk")} />
        <Model name="computerScreen" type="furniture" position={[-3.5, 0.5, 5]} scale={SCALE * 0.8} rotation={[0, Math.PI, 0]} />
        <Model name="chairDesk" type="furniture" position={[-3.5, 0, 2]} scale={SCALE} rotation={[0, Math.PI, 0]} />

        {/* Server rack */}
        <Model name="cabinetTelevision" type="furniture" position={[-12.5, 0, 1.5]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} onClick={() => onEgg?.("server")} />

        {/* Office lounge — back area z≈9 */}
        <Model name="tableCoffee" type="furniture" position={[-8.5, 0, 9]} scale={SCALE * 0.9} />
        <Model name="loungeChair" type="furniture" position={[-11, 0, 9.5]} scale={SCALE} rotation={[0, Math.PI / 3, 0]} />
        <Model name="loungeChair" type="furniture" position={[-6.5, 0, 9.5]} scale={SCALE} rotation={[0, -Math.PI / 3, 0]} />

        {/* === CONFERENCE FURNITURE (x -2..5, z 0..12) === */}
        <Model name="tableRound" type="furniture" position={[1.5, 0, 6]} scale={SCALE} />
        <Model name="chairRounded" type="furniture" position={[0.1, 0, 6]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} />
        <Model name="chairRounded" type="furniture" position={[2.9, 0, 6]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} />
        <Model name="chairRounded" type="furniture" position={[1.5, 0, 4.6]} scale={SCALE} rotation={[0, Math.PI, 0]} />
        <Model name="chairRounded" type="furniture" position={[1.5, 0, 7.4]} scale={SCALE} />
        <Model name="cabinetTelevision" type="furniture" position={[4, 0, 2]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} onClick={() => onEgg?.("tv")} />

        {/* === PAREDES EXTERNAS (x -13..+13, z 0..12, h 3) === */}
        {/* Parede traseira (z=0) */}
        <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[26, 3, 0.2]} />
          {wallMat("#4a4a5e")}
        </mesh>
        {/* Parede frontal (z=12) — 4 segmentos com 3 vãos: centro (x=-4..4) + laterais (x≈-8 e x≈8) */}
        <mesh position={[-11.75, 1.5, 12]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 3, 0.2]} />{/* x=-13..-10.5 */}
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[-5.25, 1.5, 12]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 3, 0.2]} />{/* x=-6.5..-4 */}
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[5.25, 1.5, 12]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 3, 0.2]} />{/* x=4..6.5 */}
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[11.75, 1.5, 12]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 3, 0.2]} />{/* x=10.5..13 */}
          {wallMat("#4a4a5e")}
        </mesh>
        {/* Parede esquerda (x=-13) */}
        <mesh position={[-13, 1.5, 6]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 3, 12]} />
          {wallMat("#4a4a5e")}
        </mesh>
        {/* Parede direita (x=+13) */}
        <mesh position={[13, 1.5, 6]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 3, 12]} />
          {wallMat("#4a4a5e")}
        </mesh>

        {/* === ENFEITES DE PAREDE === */}
        {/* Cantos traseiros — plantas grandes */}
        <Model name="pottedPlant" type="furniture" position={[-12.4, 0, 0.5]} scale={SCALE} />
        <Model name="pottedPlant" type="furniture" position={[12.4, 0, 0.5]} scale={SCALE} />
        {/* Ao longo da parede traseira — office */}
        <Model name="plantSmall1" type="furniture" position={[-10, 0, 0.4]} scale={SCALE} />
        <Model name="plantSmall2" type="furniture" position={[-7, 0, 0.4]} scale={SCALE} />
        <Model name="plantSmall3" type="furniture" position={[-4, 0, 0.4]} scale={SCALE} />
        {/* Ao longo da parede traseira — conference */}
        <Model name="plantSmall1" type="furniture" position={[0.5, 0, 0.4]} scale={SCALE} />
        <Model name="plantSmall3" type="furniture" position={[3.5, 0, 0.4]} scale={SCALE} />
        {/* Ao longo da parede traseira — kitchen */}
        <Model name="plantSmall2" type="furniture" position={[6.5, 0, 0.4]} scale={SCALE} />
        <Model name="pottedPlant"  type="furniture" position={[11, 0, 0.4]} scale={SCALE} />
        {/* Parede esquerda (x=-12.5) */}
        <Model name="pottedPlant" type="furniture" position={[-12.4, 0, 6]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} />
        <Model name="plantSmall2" type="furniture" position={[-12.4, 0, 10]} scale={SCALE} rotation={[0, Math.PI / 2, 0]} />
        {/* Parede direita (x=12.5) */}
        <Model name="pottedPlant" type="furniture" position={[12.4, 0, 6]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} />
        <Model name="plantSmall1" type="furniture" position={[12.4, 0, 10]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} />
        {/* Estantes no office (parede traseira) */}
        <Model name="bookcaseClosed" type="furniture" position={[-11, 0, 0.5]} scale={SCALE * 0.9} />
        <Model name="bookcaseOpen"   type="furniture" position={[-5.5, 0, 0.5]} scale={SCALE * 0.9} />
        {/* Luminárias de chão nos cantos frontais */}
        <Model name="lampSquareFloor" type="furniture" position={[-12.4, 0, 11.5]} scale={SCALE} />
        <Model name="lampSquareFloor" type="furniture" position={[12.4, 0, 11.5]} scale={SCALE} />

        {/* === KITCHEN FURNITURE (x 5..13, z 0..12) === */}
        <Model name="kitchenBar" type="furniture" position={[7.5, 0, 2]} scale={SCALE} onClick={() => onEgg?.("counter")} />
        <Model name="kitchenBar" type="furniture" position={[10, 0, 2]} scale={SCALE} />
        <Model name="kitchenCoffeeMachine" type="furniture" position={[8.5, 0.5, 2]} scale={SCALE * 0.6} onClick={() => onEgg?.("coffee")} />
        <Model name="kitchenFridge" type="furniture" position={[12.5, 0, 2]} scale={SCALE} rotation={[0, -Math.PI / 2, 0]} onClick={() => onEgg?.("fridge")} />
        <Model name="tableCoffee" type="furniture" position={[9, 0, 8]} scale={SCALE * 0.9} />
        <Model name="loungeChair" type="furniture" position={[7, 0, 8.5]} scale={SCALE} rotation={[0, Math.PI / 4, 0]} />
        <Model name="loungeChair" type="furniture" position={[11, 0, 8.5]} scale={SCALE} rotation={[0, -Math.PI / 4, 0]} />

        {/* === ZONA DE WORKSPACE (z=12..23) === */}

        {/* Piso workspace — textura escura diferenciada */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 17.5]} receiveShadow>
          <planeGeometry args={[26, 11]} />
          <meshStandardMaterial color={tex.workspace ? "#ffffff" : "#252535"} map={tex.workspace ?? null} roughness={1} />
        </mesh>

        {/* Parede traseira workspace (z=23) */}
        <mesh position={[0, 1.5, 23]} castShadow receiveShadow>
          <boxGeometry args={[26, 3, 0.2]} />
          {wallMat("#4a4a5e")}
        </mesh>

        {/* Extensão parede esquerda (x=-13, z=12..23) */}
        <mesh position={[-13, 1.5, 17.5]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 3, 11]} />
          {wallMat("#4a4a5e")}
        </mesh>

        {/* Extensão parede direita (x=+13, z=12..23) */}
        <mesh position={[13, 1.5, 17.5]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 3, 11]} />
          {wallMat("#4a4a5e")}
        </mesh>

        {/* Divisórias de coluna x=-4: só fundo de cada fileira — frente e corredor entre fileiras abertos */}
        <mesh position={[-4, 0.75, 16.45]} castShadow receiveShadow>
          <boxGeometry args={[0.15, 1.5, 1.9]} />{/* z=15.5..17.4 — fundo fileira 1 */}
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[-4, 0.75, 20.8]} castShadow receiveShadow>
          <boxGeometry args={[0.15, 1.5, 4.4]} />{/* z=18.6..23 — fileira 2 */}
          {wallMat("#4a4a5e")}
        </mesh>

        {/* Divisórias de coluna x=+4 */}
        <mesh position={[4, 0.75, 16.45]} castShadow receiveShadow>
          <boxGeometry args={[0.15, 1.5, 1.9]} />{/* z=15.5..17.4 */}
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[4, 0.75, 20.8]} castShadow receiveShadow>
          <boxGeometry args={[0.15, 1.5, 4.4]} />{/* z=18.6..23 */}
          {wallMat("#4a4a5e")}
        </mesh>

        {/* Separador de fileiras z=17.5 — só extremidades, 3 passagens abertas (x≈-8, 0, +8) */}
        <mesh position={[-11.5, 0.75, 17.5]} castShadow receiveShadow>
          <boxGeometry args={[3, 1.5, 0.15]} />{/* x=-13..-10 */}
          {wallMat("#4a4a5e")}
        </mesh>
        <mesh position={[11.5, 0.75, 17.5]} castShadow receiveShadow>
          <boxGeometry args={[3, 1.5, 0.15]} />{/* x=10..13 */}
          {wallMat("#4a4a5e")}
        </mesh>

        {/* === FILEIRA 1 — cubículos (z=12.5..17.5, agente z=15.5) === */}
        {/* x=-8 */}
        <Model name="desk" type="furniture" position={[-8, 0, 14.5]} scale={SCALE} rotation={[0, 0, 0]} />
        <Model name="computerScreen" type="furniture" position={[-8, 0.5, 14.5]} scale={SCALE * 0.8} rotation={[0, 0, 0]} />
        <Model name="chairDesk" type="furniture" position={[-8, 0, 16.5]} scale={SCALE} rotation={[0, 0, 0]} />
        {/* x=0 */}
        <Model name="desk" type="furniture" position={[0, 0, 14.5]} scale={SCALE} rotation={[0, 0, 0]} />
        <Model name="computerScreen" type="furniture" position={[0, 0.5, 14.5]} scale={SCALE * 0.8} rotation={[0, 0, 0]} />
        <Model name="chairDesk" type="furniture" position={[0, 0, 16.5]} scale={SCALE} rotation={[0, 0, 0]} />
        {/* x=+8 */}
        <Model name="desk" type="furniture" position={[8, 0, 14.5]} scale={SCALE} rotation={[0, 0, 0]} />
        <Model name="computerScreen" type="furniture" position={[8, 0.5, 14.5]} scale={SCALE * 0.8} rotation={[0, 0, 0]} />
        <Model name="chairDesk" type="furniture" position={[8, 0, 16.5]} scale={SCALE} rotation={[0, 0, 0]} />

        {/* === FILEIRA 2 — cubículos (z=19..23, agente z=21) === */}
        {/* x=-8 */}
        <Model name="desk" type="furniture" position={[-8, 0, 20]} scale={SCALE} rotation={[0, 0, 0]} />
        <Model name="computerScreen" type="furniture" position={[-8, 0.5, 20]} scale={SCALE * 0.8} rotation={[0, 0, 0]} />
        <Model name="chairDesk" type="furniture" position={[-8, 0, 22]} scale={SCALE} rotation={[0, 0, 0]} />
        {/* x=0 */}
        <Model name="desk" type="furniture" position={[0, 0, 20]} scale={SCALE} rotation={[0, 0, 0]} />
        <Model name="computerScreen" type="furniture" position={[0, 0.5, 20]} scale={SCALE * 0.8} rotation={[0, 0, 0]} />
        <Model name="chairDesk" type="furniture" position={[0, 0, 22]} scale={SCALE} rotation={[0, 0, 0]} />
        {/* x=+8 */}
        <Model name="desk" type="furniture" position={[8, 0, 20]} scale={SCALE} rotation={[0, 0, 0]} />
        <Model name="computerScreen" type="furniture" position={[8, 0.5, 20]} scale={SCALE * 0.8} rotation={[0, 0, 0]} />
        <Model name="chairDesk" type="furniture" position={[8, 0, 22]} scale={SCALE} rotation={[0, 0, 0]} />
      </group>
    </Suspense>
  );
}
