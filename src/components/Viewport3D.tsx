import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Compass, Eye, Layers } from 'lucide-react';
import { WALL_COLOR_META } from '../data/presets';
import {
  ApartmentProject,
  CameraPreset,
  FurnitureItem,
  Opening,
  Room,
  SelectionTarget,
  WallCutMode,
  WallSide,
} from '../types/apartment';
import { clampOpeningOffset, getProjectBounds, getWallLength } from '../utils/geometry';
import { getFloorTexture } from '../utils/proceduralTextures';

interface Viewport3DProps {
  project: ApartmentProject;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.09)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompositeFurniture(
  item: FurnitureItem,
  isSelected: boolean
): THREE.Group {
  const group = new THREE.Group();
  const w = item.width;
  const d = item.depth;

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x8d6342,
    roughness: 0.42,
    metalness: 0.05,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262e3b,
    roughness: 0.3,
    metalness: 0.8,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.16,
    metalness: 0.92,
  });
  const fabricMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0x3b82f6 : 0x5c6b7f,
    roughness: 0.88,
    metalness: 0.02,
  });
  const lightFabricMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0x93c5fd : 0xf1f3f6,
    roughness: 0.85,
    metalness: 0.0,
  });
  const cabinetMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xdbeafe : 0xe9ecf1,
    roughness: 0.5,
    metalness: 0.04,
  });
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xfafbfc,
    roughness: 0.15,
    metalness: 0.05,
  });

  const addBox = (
    bw: number,
    bh: number,
    bd: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  if (item.kind === 'sofa') {
    const legH = 0.12;
    const baseH = 0.22;
    // 4 legs
    for (const lx of [-w / 2 + 0.08, w / 2 - 0.08]) {
      for (const lz of [-d / 2 + 0.08, d / 2 - 0.08]) {
        addBox(0.05, legH, 0.05, lx, legH / 2, lz, woodMat);
      }
    }
    // Base & seat cushions
    addBox(w - 0.04, baseH, d - 0.04, 0, legH + baseH / 2, 0, fabricMat);
    const seatW = (w - 0.36) / 2;
    addBox(seatW - 0.02, 0.14, d - 0.24, -seatW / 2 - 0.01, legH + baseH + 0.07, 0.07, lightFabricMat);
    addBox(seatW - 0.02, 0.14, d - 0.24, seatW / 2 + 0.01, legH + baseH + 0.07, 0.07, lightFabricMat);
    // Backrest & armrests
    addBox(w, 0.52, 0.2, 0, legH + baseH + 0.26, -d / 2 + 0.1, fabricMat);
    addBox(0.16, 0.36, d, -w / 2 + 0.08, legH + baseH + 0.18, 0, fabricMat);
    addBox(0.16, 0.36, d, w / 2 - 0.08, legH + baseH + 0.18, 0, fabricMat);
  } else if (item.kind === 'bed') {
    const legH = 0.1;
    const frameH = 0.22;
    for (const lx of [-w / 2 + 0.08, w / 2 - 0.08]) {
      for (const lz of [-d / 2 + 0.08, d / 2 - 0.08]) {
        addBox(0.06, legH, 0.06, lx, legH / 2, lz, woodMat);
      }
    }
    addBox(w, frameH, d, 0, legH + frameH / 2, 0, woodMat);
    addBox(w + 0.04, 0.95, 0.1, 0, 0.95 / 2, -d / 2 + 0.05, fabricMat);
    addBox(w - 0.08, 0.2, d - 0.12, 0, legH + frameH + 0.08, 0.02, lightFabricMat);
    addBox(w - 0.1, 0.06, d * 0.62, 0, legH + frameH + 0.2, d * 0.16, fabricMat);
    // Pillows
    addBox(w * 0.36, 0.1, 0.36, -w * 0.22, legH + frameH + 0.23, -d / 2 + 0.34, lightFabricMat);
    addBox(w * 0.36, 0.1, 0.36, w * 0.22, legH + frameH + 0.23, -d / 2 + 0.34, lightFabricMat);
  } else if (item.kind === 'table') {
    const topH = 0.05;
    const legH = 0.72;
    addBox(w, topH, d, 0, legH + topH / 2, 0, woodMat);
    for (const lx of [-w / 2 + 0.08, w / 2 - 0.08]) {
      for (const lz of [-d / 2 + 0.08, d / 2 - 0.08]) {
        addBox(0.05, legH, 0.05, lx, legH / 2, lz, darkMetalMat);
      }
    }
    // 4 subtle chairs
    for (const cz of [-d / 2 - 0.18, d / 2 + 0.18]) {
      for (const cx of [-w * 0.24, w * 0.24]) {
        const dir = cz > 0 ? 1 : -1;
        addBox(0.4, 0.04, 0.4, cx, 0.45, cz, lightFabricMat);
        addBox(0.4, 0.4, 0.04, cx, 0.65, cz + dir * 0.18, fabricMat);
        addBox(0.34, 0.43, 0.34, cx, 0.215, cz, darkMetalMat);
      }
    }
  } else if (item.kind === 'kitchen_set') {
    // Lower cabinets + countertop
    addBox(w, 0.85, d, 0, 0.425, 0, cabinetMat);
    addBox(w + 0.02, 0.04, d + 0.02, 0, 0.87, 0, darkMetalMat);
    // Upper wall cabinets
    addBox(w, 0.72, 0.34, 0, 1.88, -d / 2 + 0.17, cabinetMat);
    // Sink + chrome faucet
    addBox(0.48, 0.02, d - 0.18, -w / 2 + 0.4, 0.895, 0.02, chromeMat);
    addBox(0.04, 0.24, 0.04, -w / 2 + 0.4, 1.01, -d / 2 + 0.14, chromeMat);
    // Induction cooktop
    addBox(0.58, 0.015, d - 0.16, w / 2 - 0.45, 0.9, 0.02, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.4 }));
  } else if (item.kind === 'wardrobe') {
    const h = 2.15;
    addBox(w, 0.08, d - 0.04, 0, 0.04, 0, darkMetalMat);
    addBox(w, h - 0.08, d - 0.02, 0, 0.08 + (h - 0.08) / 2, -0.01, cabinetMat);
    addBox(w / 2 - 0.015, h - 0.12, 0.025, -w / 4, h / 2 + 0.02, d / 2, lightFabricMat);
    addBox(w / 2 - 0.015, h - 0.12, 0.025, w / 4, h / 2 + 0.02, d / 2, lightFabricMat);
    addBox(0.02, 0.45, 0.03, -0.05, 1.1, d / 2 + 0.02, chromeMat);
    addBox(0.02, 0.45, 0.03, 0.05, 1.1, d / 2 + 0.02, chromeMat);
  } else if (item.kind === 'desk') {
    const h = 0.74;
    addBox(w, 0.04, d, 0, h, 0, woodMat);
    addBox(0.04, h - 0.02, d - 0.08, -w / 2 + 0.06, (h - 0.02) / 2, 0, darkMetalMat);
    addBox(0.04, h - 0.02, d - 0.08, w / 2 - 0.06, (h - 0.02) / 2, 0, darkMetalMat);
    // Monitor
    addBox(0.56, 0.34, 0.03, 0, h + 0.28, -d * 0.25, darkMetalMat);
    addBox(0.06, 0.12, 0.06, 0, h + 0.08, -d * 0.25, darkMetalMat);
    // Chair
    addBox(0.46, 0.06, 0.46, 0, 0.46, d / 2 + 0.28, fabricMat);
    addBox(0.44, 0.42, 0.05, 0, 0.68, d / 2 + 0.48, fabricMat);
    addBox(0.06, 0.44, 0.06, 0, 0.22, d / 2 + 0.28, chromeMat);
  } else if (item.kind === 'bathtub') {
    addBox(w, 0.56, d, 0, 0.28, 0, ceramicMat);
    addBox(w - 0.16, 0.04, d - 0.16, 0, 0.55, 0, new THREE.MeshStandardMaterial({ color: 0xd8f3f9, roughness: 0.1, metalness: 0.1 }));
    addBox(0.05, 0.22, 0.05, -w / 2 + 0.12, 0.67, 0, chromeMat);
    addBox(0.14, 0.04, 0.04, -w / 2 + 0.18, 0.76, 0, chromeMat);
  } else if (item.kind === 'toilet') {
    addBox(w * 0.75, 0.38, d * 0.6, 0, 0.19, 0.06, ceramicMat);
    addBox(w * 0.88, 0.06, d * 0.7, 0, 0.41, 0.08, ceramicMat);
    addBox(w * 0.92, 0.42, 0.18, 0, 0.6, -d / 2 + 0.1, ceramicMat);
    addBox(0.06, 0.02, 0.04, 0, 0.82, -d / 2 + 0.1, chromeMat);
  }

  group.position.set(item.x, 0.025, item.z);
  group.rotation.y = -(item.rotation * Math.PI) / 180;
  return group;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  project,
  selection,
  onSelect,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [wallCutMode, setWallCutMode] = useState<WallCutMode>('cutaway');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState(false);

  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    aptGroup: THREE.Group;
    clickables: THREE.Object3D[];
    isSoftwareGl: boolean;
    requestRender: () => void;
    transition: {
      active: boolean;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
    };
    maxAnisotropy: number;
  } | null>(null);

  const rebuildSceneGeometry = (
    proj: ApartmentProject,
    sel: SelectionTarget,
    cutMode: WallCutMode
  ) => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const { aptGroup, clickables, maxAnisotropy, requestRender } = ctx;

    // Dispose old meshes in aptGroup
    while (aptGroup.children.length > 0) {
      const child = aptGroup.children[0];
      aptGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mt) => mt.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
    }
    clickables.length = 0;

    const bounds = getProjectBounds(proj.rooms);
    const offsetX = -bounds.centerX;
    const offsetZ = -bounds.centerZ;

    // Base architectural plinth under apartment
    const plinthW = Math.max(bounds.width + 1.4, 5);
    const plinthD = Math.max(bounds.depth + 1.4, 5);
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(plinthW, 0.14, plinthD),
      new THREE.MeshStandardMaterial({
        color: 0xe6e9ef,
        roughness: 0.85,
        metalness: 0.04,
      })
    );
    plinth.position.set(0, -0.07, 0);
    plinth.receiveShadow = true;
    aptGroup.add(plinth);

    const wallHex = WALL_COLOR_META[proj.wallColor].hex;
    const wallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(wallHex),
      roughness: 0.78,
      metalness: 0.02,
    });
    const wallSelectedMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.7,
      metalness: 0.05,
    });
    const wallTopCapMat = new THREE.MeshStandardMaterial({
      color: 0x2b3442,
      roughness: 0.55,
      metalness: 0.1,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.25,
    });
    const doorLeafMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.45,
      metalness: 0.05,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.0,
      transmission: ctx.isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: ctx.isSoftwareGl ? 0.38 : 0.92,
      ior: 1.5,
      thickness: 0.04,
    });

    const wallT = proj.wallThickness;
    const fullH = proj.ceilingHeight;
    const activeWallH =
      cutMode === 'full'
        ? fullH
        : cutMode === 'cutaway'
        ? Math.min(fullH, 1.35)
        : 0.48;

    const addWallSegment = (
      x: number,
      z: number,
      len: number,
      thick: number,
      bottomY: number,
      topY: number,
      isHorizontal: boolean,
      isRoomSelected: boolean
    ) => {
      const h = topY - bottomY;
      if (h <= 0.02 || len <= 0.01) return;
      const bw = isHorizontal ? len : thick;
      const bd = isHorizontal ? thick : len;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bw, h, bd),
        isRoomSelected ? wallSelectedMat : wallMat
      );
      mesh.position.set(x, bottomY + h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      aptGroup.add(mesh);

      // Dark architectural cut cap when cutaway
      if (cutMode !== 'full' && Math.abs(topY - activeWallH) < 0.02) {
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(bw + 0.004, 0.018, bd + 0.004),
          wallTopCapMat
        );
        cap.position.set(x, topY + 0.009, z);
        aptGroup.add(cap);
      }
    };

    // Build Rooms (Floors + Walls with real cut openings)
    proj.rooms.forEach((room: Room) => {
      const isRoomSel = sel?.kind === 'room' && sel.id === room.id;
      const rx = room.x + offsetX + room.width / 2;
      const rz = room.z + offsetZ + room.depth / 2;

      const tex = getFloorTexture(room.floorMaterial, maxAnisotropy).clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, room.width / 1.5), Math.max(1, room.depth / 1.5));

      const floorMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: isRoomSel ? 0xdbeafe : 0xffffff,
        roughness: room.floorMaterial === 'tile' ? 0.35 : 0.65,
        metalness: 0.04,
      });

      const floorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(room.width, 0.024, room.depth),
        floorMat
      );
      floorMesh.position.set(rx, 0.012, rz);
      floorMesh.receiveShadow = true;
      floorMesh.userData.selectTarget = { kind: 'room', id: room.id } satisfies SelectionTarget;
      aptGroup.add(floorMesh);
      clickables.push(floorMesh);

      // Build 4 walls with openings
      const walls: WallSide[] = ['north', 'south', 'west', 'east'];
      walls.forEach((side) => {
        const wallLen = getWallLength(room, side);
        const isHorizontal = side === 'north' || side === 'south';
        const roomOpenings = proj.openings
          .filter((o: Opening) => o.roomId === room.id && o.wall === side)
          .map((o) => ({
            ...o,
            offset: clampOpeningOffset(o, wallLen),
          }))
          .sort((a, b) => a.offset - b.offset);

        const wallCenterFixed =
          side === 'north'
            ? room.z + offsetZ
            : side === 'south'
            ? room.z + room.depth + offsetZ
            : side === 'west'
            ? room.x + offsetX
            : room.x + room.width + offsetX;

        const wallStart = isHorizontal ? room.x + offsetX : room.z + offsetZ;

        let cursor = 0;
        roomOpenings.forEach((op) => {
          const start = Math.max(cursor, op.offset);
          const end = Math.min(wallLen, start + op.width);

          // Solid wall before opening
          if (start > cursor + 0.01) {
            const segLen = start - cursor;
            const segMid = wallStart + cursor + segLen / 2;
            addWallSegment(
              isHorizontal ? segMid : wallCenterFixed,
              isHorizontal ? wallCenterFixed : segMid,
              segLen,
              wallT,
              0,
              activeWallH,
              isHorizontal,
              isRoomSel
            );
          }

          // Sill below window
          const sillTop = Math.min(activeWallH, op.sillHeight);
          if (op.type === 'window' && sillTop > 0.02) {
            const segMid = wallStart + start + (end - start) / 2;
            addWallSegment(
              isHorizontal ? segMid : wallCenterFixed,
              isHorizontal ? wallCenterFixed : segMid,
              end - start,
              wallT,
              0,
              sillTop,
              isHorizontal,
              isRoomSel
            );
          }

          // Lintel above opening (if wall height exceeds opening top)
          const opTop = op.sillHeight + op.height;
          if (activeWallH > opTop + 0.02) {
            const segMid = wallStart + start + (end - start) / 2;
            addWallSegment(
              isHorizontal ? segMid : wallCenterFixed,
              isHorizontal ? wallCenterFixed : segMid,
              end - start,
              wallT,
              opTop,
              activeWallH,
              isHorizontal,
              isRoomSel
            );
          }

          // 3D Window or Door frame + glass/leaf
          const opW = end - start;
          const visOpTop = Math.min(activeWallH, opTop);
          const visOpH = Math.max(0, visOpTop - op.sillHeight);
          const segMid = wallStart + start + opW / 2;

          if (visOpH > 0.05 && opW > 0.1) {
            const opGroup = new THREE.Group();
            opGroup.position.set(
              isHorizontal ? segMid : wallCenterFixed,
              op.sillHeight,
              isHorizontal ? wallCenterFixed : segMid
            );
            if (!isHorizontal) opGroup.rotation.y = Math.PI / 2;

            if (op.type === 'window') {
              // Window sill + frame + glass
              const sill = new THREE.Mesh(
                new THREE.BoxGeometry(opW + 0.04, 0.035, wallT + 0.06),
                doorLeafMat
              );
              sill.position.set(0, 0.017, 0);
              opGroup.add(sill);

              const glass = new THREE.Mesh(
                new THREE.BoxGeometry(opW - 0.06, visOpH - 0.04, 0.02),
                glassMat
              );
              glass.position.set(0, visOpH / 2, 0);
              opGroup.add(glass);

              // Mullion frame
              const leftPost = new THREE.Mesh(
                new THREE.BoxGeometry(0.04, visOpH, wallT * 0.7),
                frameMat
              );
              leftPost.position.set(-opW / 2 + 0.02, visOpH / 2, 0);
              const rightPost = leftPost.clone();
              rightPost.position.x = opW / 2 - 0.02;
              opGroup.add(leftPost, rightPost);
            } else {
              // Door jambs + open leaf at 35 deg
              const jambL = new THREE.Mesh(
                new THREE.BoxGeometry(0.04, visOpH, wallT + 0.02),
                frameMat
              );
              jambL.position.set(-opW / 2 + 0.02, visOpH / 2, 0);
              const jambR = jambL.clone();
              jambR.position.x = opW / 2 - 0.02;
              opGroup.add(jambL, jambR);

              const doorPivot = new THREE.Group();
              doorPivot.position.set(-opW / 2 + 0.04, 0, 0);
              doorPivot.rotation.y = -0.6;
              const leaf = new THREE.Mesh(
                new THREE.BoxGeometry(opW - 0.08, visOpH - 0.02, 0.04),
                doorLeafMat
              );
              leaf.position.set((opW - 0.08) / 2, (visOpH - 0.02) / 2, 0);
              leaf.castShadow = true;
              doorPivot.add(leaf);
              opGroup.add(doorPivot);
            }

            aptGroup.add(opGroup);
          }

          cursor = end;
        });

        // Remaining solid wall after last opening
        if (wallLen > cursor + 0.01) {
          const segLen = wallLen - cursor;
          const segMid = wallStart + cursor + segLen / 2;
          addWallSegment(
            isHorizontal ? segMid : wallCenterFixed,
            isHorizontal ? wallCenterFixed : segMid,
            segLen,
            wallT,
            0,
            activeWallH,
            isHorizontal,
            isRoomSel
          );
        }
      });
    });

    // Build Composite Furniture
    proj.furniture.forEach((item) => {
      const isItemSel = sel?.kind === 'furniture' && sel.id === item.id;
      const furniGroup = buildCompositeFurniture(item, isItemSel);
      furniGroup.position.x += offsetX;
      furniGroup.position.z += offsetZ;
      furniGroup.traverse((child) => {
        child.userData.selectTarget = { kind: 'furniture', id: item.id } satisfies SelectionTarget;
      });
      aptGroup.add(furniGroup);
      clickables.push(furniGroup);
    });

    requestRender();
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 600;
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0xeef1f6);
    scene.background = bgColor;
    scene.fog = new THREE.Fog(0xeef1f6, 22, 56);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(8.5, 8.8, 10.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2.5;
    controls.maxDistance = 32;
    controls.target.set(0, 0.6, 0);

    // Three-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight(0xdcebff, 0x8b7e74, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.55);
    keyLight.position.set(10, 16, 11);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 45;
    const d = 11;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0ecff, 0.5);
    rimLight.position.set(-10, 8, -10);
    scene.add(rimLight);

    // Soft radial contact shadow plane under plinth
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.145;
    scene.add(contactPlane);

    const aptGroup = new THREE.Group();
    scene.add(aptGroup);

    const clickables: THREE.Object3D[] = [];
    const transition = {
      active: false,
      targetPos: new THREE.Vector3(),
      targetLook: new THREE.Vector3(),
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const delta = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        let needsMore = false;
        if (transition.active) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            transition.targetPos.x,
            7,
            delta
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            transition.targetPos.y,
            7,
            delta
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            transition.targetPos.z,
            7,
            delta
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            transition.targetLook.x,
            7,
            delta
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            transition.targetLook.y,
            7,
            delta
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            transition.targetLook.z,
            7,
            delta
          );

          const distPos = _vec3A.copy(camera.position).distanceTo(transition.targetPos);
          const distLook = _vec3B.copy(controls.target).distanceTo(transition.targetLook);
          if (distPos < 0.03 && distLook < 0.03) {
            transition.active = false;
          } else {
            needsMore = true;
          }
        }

        const dampingActive = controls.update();
        if (dampingActive && controls.enableDamping) {
          needsMore = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      transition.active = false;
    });

    // Raycast selection on tap/click (distinguish drag vs tap)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, true);
      if (hits.length > 0) {
        const hit = hits[0].object;
        if (hit.userData.selectTarget) {
          onSelectRef.current(hit.userData.selectTarget as SelectionTarget);
        }
      } else {
        onSelectRef.current(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (!r || r.width <= 0 || r.height <= 0) return;
      camera.aspect = r.width / r.height;
      camera.updateProjectionMatrix();
      renderer.setSize(r.width, r.height);
      requestRender();
    });
    ro.observe(mount);

    sceneRef.current = {
      scene,
      camera,
      renderer,
      controls,
      aptGroup,
      clickables,
      isSoftwareGl,
      requestRender,
      transition,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
    };

    rebuildSceneGeometry(project, selection, wallCutMode);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update 3D apartment geometry whenever project, selection, or wallCutMode changes
  useEffect(() => {
    rebuildSceneGeometry(project, selection, wallCutMode);
  }, [project, selection, wallCutMode]);

  // Smoothly animate camera when cameraPreset changes
  const applyCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const ctx = sceneRef.current;
    if (!ctx) return;
    const b = getProjectBounds(project.rooms);
    const span = Math.max(b.width, b.depth, 5);

    if (preset === 'iso') {
      ctx.transition.targetPos.set(span * 0.85, span * 0.9, span * 1.05);
      ctx.transition.targetLook.set(0, 0.5, 0);
    } else if (preset === 'top') {
      ctx.transition.targetPos.set(0, span * 1.55, 0.01);
      ctx.transition.targetLook.set(0, 0, 0);
    } else {
      ctx.transition.targetPos.set(0.2, 1.65, span * 0.42);
      ctx.transition.targetLook.set(0, 1.1, -1.2);
    }
    ctx.transition.active = true;
    ctx.requestRender();
  };

  if (webglError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#EEF1F6] p-6 text-center">
        <p className="text-base font-semibold text-[#18202C]">
          3D-просмотр временно недоступен на этом устройстве
        </p>
        <p className="text-sm text-[#64748B] mt-1 max-w-md">
          Вы можете продолжать работу с точным 2D-чертежом — все размеры и площадь рассчитываются автоматически.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#EEF1F6] select-none">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {/* Collapsible Bottom Control Dock (no backdrop-filter over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[95vw]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1.5 px-3 py-1.5 rounded-t-xl rounded-b-md bg-white/95 border border-[#E2E6EC] text-xs font-medium text-[#18202C] shadow-sm flex items-center gap-1.5 whitespace-nowrap"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'Свернуть панель 3D' : 'Управление 3D'}</span>
        </button>

        {dockOpen && (
          <div className="bg-white/95 border border-[#E2E6EC] rounded-2xl p-2 shadow-md flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 sm:gap-3">
            {/* Camera Presets */}
            <div className="flex items-center gap-1 bg-[#F1F4F8] p-1 rounded-xl">
              <Compass className="w-4 h-4 text-[#64748B] mx-1.5 shrink-0 hidden sm:block" />
              {(
                [
                  { id: 'iso', label: 'Изометрия' },
                  { id: 'top', label: 'Сверху' },
                  { id: 'interior', label: 'Внутри' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => applyCameraPreset(cam.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    cameraPreset === cam.id
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#18202C]'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>

            <div className="hidden sm:block w-px h-7 bg-[#E2E6EC]" />

            {/* Wall Cutaway Mode */}
            <div className="flex items-center gap-1 bg-[#F1F4F8] p-1 rounded-xl">
              <Layers className="w-4 h-4 text-[#64748B] mx-1.5 shrink-0 hidden sm:block" />
              {(
                [
                  { id: 'cutaway', label: 'Срез стен' },
                  { id: 'full', label: 'Полные стены' },
                  { id: 'low', label: 'Контур' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setWallCutMode(mode.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                    wallCutMode === mode.id
                      ? 'bg-[#18202C] text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#18202C]'
                  }`}
                >
                  {mode.id === 'cutaway' && <Eye className="w-3.5 h-3.5 hidden sm:inline" />}
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
