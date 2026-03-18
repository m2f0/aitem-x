# Design Spec: 3D Scene Overhaul — Clean Studio

**Data:** 2026-03-18
**Branch:** feat/3d-kenney-environment
**Status:** Aprovado

---

## Contexto

O ambiente 3D do AITeam Team Overview usa React Three Fiber com modelos Kenney (Furniture Kit, Building Kit, Blocky Characters). A implementação atual funciona mas tem problemas:

- Texturas dos personagens e do building não carregam (falta `setResourcePath` no MTLLoader)
- Materiais são flat (cores sólidas sem roughness/metalness)
- Agentes não têm identificação clara na cena
- Sem paredes — salas são distinguidas só pela posição dos móveis
- Altura da cena limitada a 400px
- Animações não aproveitam o espaço 3D (thinking = só rotação Y)
- Personagens ficam de costas ao orbitar a câmera

---

## Decisões de Design

| Dimensão | Decisão |
|---|---|
| Estilo visual | Clean Studio — materiais warm/neutral, iluminação de estúdio |
| Identificação de agentes | Anel no chão (sempre) + label flutuante (hover) |
| Layout de salas | Salas delimitadas com half-walls e vão de porta |
| Altura da cena | 600px fixo |
| Recursos 3D | Todos: sombras, float-anim, lookAt, idle-anim, câmera focus, partículas |
| Texturas | Fix MTLLoader resourcePath — ativa texturas Kenney existentes |

---

## Design por Seção

### 1. ModelLoader.tsx — Texturas + Materiais

**Problema:** `MTLLoader` não tem `setResourcePath`, então paths relativos como `Textures/texture-a.png` no MTL não resolvem. Personagens ficam sem textura; building usa fallback de cor.

**Solução:**

`setResourcePath` recebe o base já decodificado (sem `%20`), pois o MTLLoader resolve paths de textura como string de arquivo, não como URL. Usar `decodeURIComponent(base) + '/'`:

```ts
const base = getBasePath(type)  // ex: "/models/kenney/characters/Models/OBJ%20format"
mtlLoader.setResourcePath(decodeURIComponent(base) + '/')
```

A travessia de materiais ocorre **no objeto original** (antes de `clone()`), para que todas as cópias compartilhem os materiais já substituídos. Sequência:

1. `MTLLoader` carrega o MTL com `setResourcePath` correto
2. `OBJLoader` carrega o OBJ com `setMaterials(materials)`
3. **Antes de `scene.clone()`**: traversar `scene` e para cada `Mesh`:
   - Se `type === 'furniture'`: substituir material por `MeshStandardMaterial` com paleta por nome:
     - `wood` → color `#c8a882`, roughness `0.8`, metalness `0.0`
     - `metal` / `metalDark` / `metalMedium` → color `#9ab4c8`, roughness `0.4`, metalness `0.6`
     - `carpet` → color `#6a7a8a`, roughness `1.0`
     - demais → `roughness: 0.7`, mantém cor original Kd do MTL
   - Setar `castShadow = true` em todos os Mesh (todos os tipos)
4. Retornar `scene.clone()` — clones compartilham os materiais já processados

**Impacto:** Texturas de personagens (`texture-a..r.png`) e building (`colormap.png`) passam a funcionar. Furniture ganha profundidade visual com PBR.

---

### 2. OfficeEnvironment.tsx — Paredes + Pisos por Zona

**Problema:** Escritório é espaço aberto sem separação visual entre salas.

**Solução:**

**Pisos por zona** (três `PlaneGeometry` rotacionados, `receiveShadow`):

Os pisos de zona ficam em `y = -0.005`, o piso base em `y = -0.01`. A diferença de 0.005 evita z-fighting. Os tamanhos são ajustados para evitar sobreposição:

- Office (esquerda): `#2a3a2e` — posição `[-3, -0.005, 3]`, size `8x8`
- Conference (centro): `#2a2a4a` — posição `[0, -0.005, 5]`, size `6x6`
- Kitchen (direita): `#3a2a2a` — posição `[4.5, -0.005, 3]`, size `7x7`
- Piso base: `#3a3a4a` — `PlaneGeometry(30, 30)` em `y = -0.01` (já existente, ajustar posição y)

**Half-walls** (`BoxGeometry`, altura `1.2`, espessura `0.15`, cor `#4a4a5a`, `receiveShadow`):

Cada parede é composta de dois segmentos com vão de porta (largura 1.5u) no meio:

- Parede Office|Conference (x = `-1.2`):
  - Segmento inferior: posição `[-1.2, 0.6, 2.5]`, size `[0.15, 1.2, 1.5]`
  - Segmento superior: posição `[-1.2, 0.6, 5.25]`, size `[0.15, 1.2, 1.5]`
  - Vão de porta em `z = 3.5..5.0`
- Parede Conference|Kitchen (x = `2.5`):
  - Segmento inferior: posição `[2.5, 0.6, 2.5]`, size `[0.15, 1.2, 1.5]`
  - Segmento superior: posição `[2.5, 0.6, 5.25]`, size `[0.15, 1.2, 1.5]`
  - Vão de porta em `z = 3.5..5.0`

---

### 3. AgentCharacter.tsx — Full 3D Behavior

**Interface atualizada:**
```ts
interface AgentCharacterProps {
  agent: Agent
  position: [number, number, number]
  isSelected?: boolean
  isThinking?: boolean
  isArriving?: boolean
  onClick?: (agent: Agent, clientX: number, clientY: number, ctrlKey: boolean) => void
  onFocusRequest?: (pos: THREE.Vector3) => void  // NOVO
}
```

**lookAt câmera (billboard Y):**
```ts
useFrame(({ camera }) => {
  if (!groupRef.current) return
  groupRef.current.rotation.y = Math.atan2(
    camera.position.x - groupRef.current.position.x,
    camera.position.z - groupRef.current.position.z
  )
})
```
Substitui toda a lógica de rotação anterior (`*= 0.95` e `+= delta * 0.5`).

**phaseOffset para idle animation:**
Reusar a mesma função hash de `getCharacterVariant`, convertendo o índice para radianos:
```ts
function getPhaseOffset(agentId: string): number {
  let hash = 0
  for (let i = 0; i < agentId.length; i++) {
    hash = (hash << 5) - hash + agentId.charCodeAt(i)
    hash |= 0
  }
  return (Math.abs(hash) % 628) / 100  // 0..2π
}
```

**Idle animation** (quando `!isThinking && agent.status !== 'offline'`):
```ts
const scaleRef = useRef<THREE.Object3D>(null)
// dentro do useFrame:
if (scaleRef.current && !isThinking && agent.status !== 'offline') {
  scaleRef.current.scale.y = 1 + Math.sin(clock.elapsedTime * 0.8 + phaseOffset) * 0.015
}
```

**Thinking animation** (float + balanço, substitui rotação Y anterior):
```ts
if (isThinking && groupRef.current) {
  groupRef.current.position.y = currentPos.current.y + Math.sin(clock.elapsedTime * 2.0) * 0.15
  groupRef.current.rotation.x = Math.sin(clock.elapsedTime * 1.5) * 0.05
}
```

**Partículas (thinking):** Array de 5 posições fixas ao redor da cabeça + array de `yOffset` por ref:

Posições X/Z base (fixas):
```ts
const PARTICLE_OFFSETS: [number, number][] = [
  [-0.2, 0.1], [0.2, -0.1], [0.0, 0.2], [-0.15, -0.2], [0.25, 0.15]
]
```
Cada partícula: `r=0.04`, cor `#f39c12`. `yOffsets = useRef([0.8, 0.9, 1.0, 0.85, 0.95])`.

Em `useFrame`, se `isThinking`:
```ts
yOffsets.current = yOffsets.current.map((y, i) => {
  const next = y + delta * (0.3 + i * 0.08)
  return next > 1.8 ? 0.8 + (i * 0.07) : next
})
```
Renderizado como 5 `<mesh>` posicionados em `[PARTICLE_OFFSETS[i][0], yOffsets[i], PARTICLE_OFFSETS[i][1]]`.

**Status ring:** `CylinderGeometry(0.45, 0.45, 0.04, 16)` no chão (y=`0.02`):
- `working` → `#f39c12`
- `idle` → `#00c878`
- `in-meeting` → `#3498db`
- `offline` → `#444444`

**Hover label:** `<Html>` importado de `@react-three/drei`, posição `[0, 1.8, 0]`, visível em `isHovered` (state local via `useState`):
```tsx
import { Html } from '@react-three/drei'

{isHovered && (
  <Html center distanceFactor={8} position={[0, 1.8, 0]}>
    <div style={{ background: 'rgba(0,0,0,0.72)', color: '#eee',
      fontFamily: 'monospace', fontSize: '11px', padding: '3px 8px',
      borderRadius: '4px', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
      {agent.name} · {agent.status}
    </div>
  </Html>
)}
```
`onPointerOver={(e) => { e.stopPropagation(); setIsHovered(true) }}`
`onPointerOut={() => setIsHovered(false)}`

**onFocusRequest no click:**
```ts
const handlePointerDown = (e: ...) => {
  e.stopPropagation()
  onClick?.(agent, e.clientX, e.clientY, e.ctrlKey)
  if (groupRef.current) {
    onFocusRequest?.(groupRef.current.position.clone())
  }
}
```

**Sombras:** O `<primitive>` do modelo recebe `castShadow` via travessia no `ModelLoader` (seção 1).

---

### 4. DayNightLight.tsx — Iluminação de Estúdio

Adicionar ao JSX:
```jsx
<hemisphereLight skyColor="#b0c4de" groundColor="#4a3f35" intensity={0.4} />
<directionalLight position={[-8, 5, -5]} intensity={0.2} />  {/* rim light */}
```

A `directionalLight` principal e a `ambientLight` existentes são mantidas. A `hemisphereLight` fornece fill suave com gradiente sky/ground, reduzindo sombras muito duras.

---

### 5. Scene3D.tsx — Câmera Focus + Altura

**Altura:** `style={{ width: '100%', height: '600px', minHeight: '600px' }}`

**Camera focus — estrutura:**

`useFrame` deve estar **dentro do `<Canvas>`**. Usar componente interno `CameraController` para hospedar o hook:

```tsx
// Dentro de Scene3D.tsx, antes do return
function CameraController({ focusTarget, controlsRef }: {
  focusTarget: React.MutableRefObject<THREE.Vector3 | null>
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>
}) {
  useFrame(() => {
    if (!controlsRef.current || !focusTarget.current) return
    controlsRef.current.target.lerp(focusTarget.current, 0.08)
    if (controlsRef.current.target.distanceTo(focusTarget.current) < 0.05) {
      focusTarget.current = null
    }
    controlsRef.current.update()
  })
  return null
}
```

Dentro do `<Canvas>`: `<CameraController focusTarget={focusTargetRef} controlsRef={controlsRef} />`

**Tipo do ref do OrbitControls:**
```ts
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three/examples/jsm/controls/OrbitControls.js'

const controlsRef = useRef<OrbitControlsImpl>(null)
const focusTargetRef = useRef<THREE.Vector3 | null>(null)
```

**Cancelar focus no drag:**
```tsx
<OrbitControls
  ref={controlsRef}
  onStart={() => { focusTargetRef.current = null }}
  ...resto das props existentes
/>
```

**Callback para AgentCharacter:**
```tsx
<AgentCharacter
  ...props existentes
  onFocusRequest={(pos) => { focusTargetRef.current = pos }}
/>
```

---

## Arquivos Impactados

| Arquivo | Tipo de mudança | Linhas estimadas |
|---|---|---|
| `components/scene/ModelLoader.tsx` | Reescrita (49 → ~80 linhas) | +31 |
| `components/scene/OfficeEnvironment.tsx` | Reescrita (46 → ~90 linhas) | +44 |
| `components/scene/AgentCharacter.tsx` | Reescrita (75 → ~150 linhas) | +75 |
| `components/scene/DayNightLight.tsx` | Adição (42 → ~52 linhas) | +10 |
| `components/scene/Scene3D.tsx` | Adição (104 → ~140 linhas) | +36 |

**Sem novos arquivos. Sem mudanças em MainContent, ViewToggle, globals.css ou rotas.**

---

## Fora do Escopo

- Post-processing (bloom, depth of field) — fase futura
- Pathfinding / navmesh — cancelado na fase anterior
- Transição 2D↔3D suave — cancelada na fase anterior
- Animações de walk com esqueleto — modelos OBJ não têm rig

---

## Riscos e Mitigações

| Risco | Mitigação |
|---|---|
| `Html` do Drei causa layout shift | Usar `zIndexRange={[1,10]}` e `occlude` desabilitado |
| `decodeURIComponent` falha em paths já decodificados | Paths no código são sempre encoded (`OBJ%20format`); decode é seguro |
| Camera focus conflita com drag | `onStart={() => focusTargetRef.current = null}` no OrbitControls |
| Performance com 10+ agentes + partículas | Partículas renderizadas só quando `isThinking=true`; máx 5 meshes por agente |
| Z-fighting nos pisos de zona | Pisos de zona em `y=-0.005`, piso base em `y=-0.01`; delta de 0.005 suficiente |
