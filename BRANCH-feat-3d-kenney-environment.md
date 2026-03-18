# Branch: feat/3d-kenney-environment

Resumo do trabalho realizado neste branch até o momento, incluindo planejamento e arquivos alterados.

## Objetivo

Implementar um ambiente 3D no AITeam Team Overview usando assets Kenney (Furniture Kit, Building Kit, Blocky Characters), com alternância 2D/3D e paridade de funcionalidades com a interface 2D.

---

## Planejamento das mudanças (checklist)

| # | Tarefa | Status |
|---|--------|--------|
| 1 | Criar branch feat/3d-kenney-environment e baixar/organizar assets Kenney em public/models/ | ✅ Concluído |
| 2 | Instalar three, @react-three/fiber, @react-three/drei, three-pathfinding e configurar next.config | ✅ Concluído |
| 3 | Implementar Scene3D com Canvas R3F e OfficeEnvironment (Building + Furniture Kit) | ✅ Concluído |
| 4 | Implementar AgentCharacter com Blocky Characters e animações (idle/walk) | ✅ Concluído |
| 5 | Implementar ViewToggle e integrar modo 2D/3D no MainContent | ✅ Concluído |
| 6 | Implementar CameraControls (OrbitControls ou FirstPerson) | ✅ Concluído |
| 7 | Criar navmesh e integrar three-pathfinding para movimentação entre salas | ❌ Cancelado |
| 8 | Garantir paridade total: raycast para agentes/objetos, onAgentClick, onEgg, indicadores selected/thinking/arriving, workflow banner, DayNightCycle na cena 3D | ✅ Concluído |
| 9 | Inovações Fase 7: câmera follow, transição 2D↔3D suave, iluminação DayNightCycle na cena 3D | ❌ Cancelado |
| 10 | Inovações Fase 8: post-processing bloom, conexões visuais entre agentes, tooltip 3D contextual | ❌ Cancelado |
| 11 | Integrar MTLLoader no ModelLoader para materiais Kenney | ✅ Concluído |

---

## Arquivos alterados

### Modificados (M)

| Arquivo | Alterações |
|---------|------------|
| `app/globals.css` | Estilos `.scene-3d`, `.scene-3d-loading`, `.scene-3d__workflow-banner`, `.scene-3d__workflow-icon`, `.scene-3d__workflow-label`, `.scene-3d__workflow-end` |
| `components/MainContent.tsx` | Estado `viewMode`, alternância 2D/3D, `handleAgentClick3D`, integração Scene3D, persistência em localStorage (`aiteam-view-mode`) |
| `next.config.ts` | `transpilePackages: ["three", "@react-three/fiber", "@react-three/drei"]` |
| `package.json` | Dependências: `three`, `@react-three/fiber`, `@react-three/drei`, `three-pathfinding` |
| `package-lock.json` | Lockfile atualizado |

### Adicionados (A)

| Arquivo | Descrição |
|---------|-----------|
| `components/ViewToggle.tsx` | Botão de alternância 2D/3D |
| `components/scene/Scene3D.tsx` | Canvas R3F, iluminação, OrbitControls, layout de agentes por location |
| `components/scene/OfficeEnvironment.tsx` | Ambiente com mesas, cadeiras, monitores, servidor, geladeira, cafeteira, Easter Eggs |
| `components/scene/AgentCharacter.tsx` | Blocky Characters, animação thinking (rotação), movimento por lerp |
| `components/scene/ModelLoader.tsx` | OBJLoader + MTLLoader para OBJ+MTL com materiais Kenney |
| `components/scene/DayNightLight.tsx` | ambientLight + directionalLight sincronizados com `data-time` |
| `public/models/kenney/furniture/` | Furniture Kit (OBJ, MTL, FBX, DAE) |
| `public/models/kenney/building/` | Building Kit (OBJ, MTL, FBX, DAE) |
| `public/models/kenney/characters/` | Blocky Characters (OBJ, MTL, FBX, DAE) |

---

## O que foi feito (detalhado)

### 1. Branch e assets

- Branch `feat/3d-kenney-environment` criada
- **Furniture Kit**, **Building Kit** e **Blocky Characters** baixados e organizados em `public/models/kenney/`
- Formatos: OBJ, FBX, DAE (uso principal em OBJ)
- Paths com `OBJ%20format` (espaço codificado na URL)

### 2. Stack 3D

- **Dependências instaladas:**
  - `three`
  - `@react-three/fiber` (R3F)
  - `@react-three/drei`
  - `three-pathfinding`
- `transpilePackages` configurado em `next.config.ts` para os pacotes Three.js

### 3. Componentes criados

| Componente | Caminho | Descrição |
|------------|---------|-----------|
| Scene3D | `components/scene/Scene3D.tsx` | Canvas R3F, iluminação, OrbitControls |
| OfficeEnvironment | `components/scene/OfficeEnvironment.tsx` | Ambiente com mesas, cadeiras, monitores, servidor, geladeira, cafeteira |
| AgentCharacter | `components/scene/AgentCharacter.tsx` | Blocky Characters, animação de rotação em "thinking", movimento por lerp |
| ModelLoader | `components/scene/ModelLoader.tsx` | OBJLoader + MTLLoader para carregar modelos com materiais |
| DayNightLight | `components/scene/DayNightLight.tsx` | Iluminação sincronizada com `data-time` |
| ViewToggle | `components/ViewToggle.tsx` | Alternância 2D/3D |

### 4. Integração no MainContent

- Estado `viewMode` para alternar entre salas 2D e `Scene3D`
- Preferência salva em `localStorage` (`aiteam-view-mode`)
- Paridade funcional: clique em agentes, Easter Eggs em móveis, banner de workflow, etc.

### 5. Paridade funcional 2D/3D

- `handleAgentClick3D` – adapta `onAgentClick` para cliques 3D (anchor sintético)
- Easter Eggs em: desk, monitor, server, fridge, coffee, counter
- Banner de workflow na cena 3D
- DayNightCycle na cena 3D

### 6. Materiais (MTLLoader)

- MTLLoader integrado no `ModelLoader.tsx`
- Carregamento em duas etapas: MTL → OBJ com `loader.setMaterials(materials)`
- Materiais Kenney aplicados (wood, metal, carpet, metalDark, metalMedium, etc.)
- Personagens: MTL referencia texturas em `Textures/` (pasta inexistente no projeto; usa cor base Kd)

---

## Decisões e escopo

### Cancelado / fora do escopo

- **Pathfinding** – movimento usa interpolação (lerp) em vez de navmesh/three-pathfinding
- **Inovações Fase 7** – câmera follow, transição 2D↔3D suave
- **Inovações Fase 8** – post-processing bloom, conexões visuais entre agentes, tooltip 3D contextual

### Observações técnicas

- **Modelos Kenney** – MTL usa cores sólidas (Kd/Ka/Ks), sem texturas de imagem; resultado é superfícies lisas
- **Personagens** – MTL referencia `Textures/texture-a.png` etc.; pasta não existe; fallback para cor base

---

## Estrutura de arquivos

```
public/models/kenney/
├── furniture/Models/OBJ format/   # desk, tableRound, chairRounded, computerScreen, etc.
├── building/Models/OBJ format/   # walls, floors, columns, etc.
└── characters/Models/OBJ format/ # character-a, character-b, ... character-r

components/scene/
├── Scene3D.tsx
├── OfficeEnvironment.tsx
├── AgentCharacter.tsx
├── ModelLoader.tsx
└── DayNightLight.tsx

components/ViewToggle.tsx
```

---

## Comandos

```bash
npm run dev   # Servidor em http://localhost:3000 (ou próxima porta livre)
npm run build # Build de produção
```

---

## Próximos passos possíveis

1. Adicionar texturas aos personagens (copiar pasta `Textures/` do pack Kenney)
2. Ajustar iluminação para realçar materiais
3. Converter materiais para `MeshStandardMaterial` (roughness/metalness) para visual mais moderno

---

*Última atualização: 2026-03-17*
