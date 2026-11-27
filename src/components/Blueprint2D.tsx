import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus, Ruler } from 'lucide-react';
import { ROOM_TYPE_META } from '../data/presets';
import {
  ApartmentProject,
  FurnitureItem,
  Opening,
  Room,
  SelectionTarget,
  WallSide,
} from '../types/apartment';
import {
  clampOpeningOffset,
  getProjectBounds,
  getRoomArea,
  getWallLength,
  round2,
  snapToGrid,
} from '../utils/geometry';

interface Blueprint2DProps {
  project: ApartmentProject;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onUpdateRoom: (roomId: string, patch: Partial<Room>) => void;
  onUpdateOpening: (openingId: string, patch: Partial<Opening>) => void;
  onUpdateFurniture: (furnitureId: string, patch: Partial<FurnitureItem>) => void;
  svgExportRef?: React.RefObject<SVGSVGElement | null>;
}

type DragState =
  | { kind: 'pan'; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
  | {
      kind: 'move-room';
      roomId: string;
      startWorldX: number;
      startWorldZ: number;
      origX: number;
      origZ: number;
    }
  | {
      kind: 'resize-room';
      roomId: string;
      edge: 'n' | 's' | 'e' | 'w' | 'se';
      startWorldX: number;
      startWorldZ: number;
      origRoom: Room;
    }
  | {
      kind: 'move-furniture';
      furnitureId: string;
      startWorldX: number;
      startWorldZ: number;
      origX: number;
      origZ: number;
    }
  | {
      kind: 'move-opening';
      openingId: string;
      wall: WallSide;
      wallLength: number;
      startWorldX: number;
      startWorldZ: number;
      origOffset: number;
    };

export const Blueprint2D: React.FC<Blueprint2DProps> = ({
  project,
  selection,
  onSelect,
  onUpdateRoom,
  onUpdateOpening,
  onUpdateFurniture,
  svgExportRef,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [ppm, setPpm] = useState(56); // pixels per meter
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showDimensions, setShowDimensions] = useState(true);
  const dragRef = useRef<DragState | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; ppm: number } | null>(null);
  const hasCenteredRef = useRef(false);

  const bounds = useMemo(() => getProjectBounds(project.rooms), [project.rooms]);

  const fitToView = useCallback(() => {
    const pad = 110;
    const availW = Math.max(200, size.width - pad);
    const availH = Math.max(200, size.height - pad);
    const b = getProjectBounds(project.rooms);
    const fitPpm = Math.min(availW / Math.max(b.width, 2), availH / Math.max(b.depth, 2));
    const clampedPpm = Math.max(26, Math.min(92, Math.round(fitPpm)));
    setPpm(clampedPpm);
    setPan({
      x: size.width / 2 - b.centerX * clampedPpm,
      y: size.height / 2 - b.centerZ * clampedPpm,
    });
  }, [project.rooms, size.height, size.width]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!hasCenteredRef.current && size.width > 0 && size.height > 0) {
      fitToView();
      hasCenteredRef.current = true;
    }
  }, [fitToView, size.height, size.width]);

  // Re-center when switching preset project ID
  const lastProjectIdRef = useRef(project.id);
  useEffect(() => {
    if (lastProjectIdRef.current !== project.id) {
      lastProjectIdRef.current = project.id;
      fitToView();
    }
  }, [fitToView, project.id]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, z: 0 };
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - pan.x) / ppm,
        z: (sy - pan.y) / ppm,
      };
    },
    [pan.x, pan.y, ppm]
  );

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const cx = size.width / 2;
      const cy = size.height / 2;
      const worldX = (cx - pan.x) / ppm;
      const worldZ = (cy - pan.y) / ppm;
      const nextPpm = Math.max(20, Math.min(160, ppm * factor));
      setPpm(nextPpm);
      setPan({
        x: cx - worldX * nextPpm,
        y: cy - worldZ * nextPpm,
      });
    },
    [pan.x, pan.y, ppm, size.height, size.width]
  );

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const worldX = (sx - pan.x) / ppm;
    const worldZ = (sy - pan.y) / ppm;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextPpm = Math.max(20, Math.min(160, ppm * factor));
    setPpm(nextPpm);
    setPan({
      x: sx - worldX * nextPpm,
      y: sy - worldZ * nextPpm,
    });
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist, ppm };
      dragRef.current = null;
      return;
    }

    onSelect(null);
    dragRef.current = {
      kind: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / Math.max(1, pinchStartRef.current.dist);
      const nextPpm = Math.max(20, Math.min(160, pinchStartRef.current.ppm * ratio));
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const sx = cx - rect.left;
        const sy = cy - rect.top;
        const wx = (sx - pan.x) / ppm;
        const wz = (sy - pan.y) / ppm;
        setPpm(nextPpm);
        setPan({ x: sx - wx * nextPpm, y: sy - wz * nextPpm });
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.kind === 'pan') {
      setPan({
        x: drag.startPanX + (e.clientX - drag.startClientX),
        y: drag.startPanY + (e.clientY - drag.startClientY),
      });
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);
    const dx = world.x - drag.startWorldX;
    const dz = world.z - drag.startWorldZ;

    if (drag.kind === 'move-room') {
      onUpdateRoom(drag.roomId, {
        x: round2(snapToGrid(drag.origX + dx, 0.1)),
        z: round2(snapToGrid(drag.origZ + dz, 0.1)),
      });
    } else if (drag.kind === 'resize-room') {
      const r = drag.origRoom;
      const minSize = 1.0;
      let { x, z, width, depth } = r;

      if (drag.edge === 'e' || drag.edge === 'se') {
        width = Math.max(minSize, round2(snapToGrid(r.width + dx, 0.1)));
      }
      if (drag.edge === 's' || drag.edge === 'se') {
        depth = Math.max(minSize, round2(snapToGrid(r.depth + dz, 0.1)));
      }
      if (drag.edge === 'w') {
        const nextX = round2(snapToGrid(r.x + dx, 0.1));
        const maxLeft = r.x + r.width - minSize;
        x = Math.min(nextX, maxLeft);
        width = round2(r.x + r.width - x);
      }
      if (drag.edge === 'n') {
        const nextZ = round2(snapToGrid(r.z + dz, 0.1));
        const maxTop = r.z + r.depth - minSize;
        z = Math.min(nextZ, maxTop);
        depth = round2(r.z + r.depth - z);
      }

      onUpdateRoom(drag.roomId, { x, z, width, depth });
    } else if (drag.kind === 'move-furniture') {
      onUpdateFurniture(drag.furnitureId, {
        x: round2(snapToGrid(drag.origX + dx, 0.05)),
        z: round2(snapToGrid(drag.origZ + dz, 0.05)),
      });
    } else if (drag.kind === 'move-opening') {
      const delta = drag.wall === 'north' || drag.wall === 'south' ? dx : dz;
      const opening = project.openings.find((o) => o.id === drag.openingId);
      if (opening) {
        const clamped = clampOpeningOffset(
          { offset: snapToGrid(drag.origOffset + delta, 0.05), width: opening.width },
          drag.wallLength
        );
        onUpdateOpening(drag.openingId, { offset: clamped });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    dragRef.current = null;
  };

  // Grid bounds in world meters
  const worldMinX = Math.floor(-pan.x / ppm) - 2;
  const worldMaxX = Math.ceil((size.width - pan.x) / ppm) + 2;
  const worldMinZ = Math.floor(-pan.y / ppm) - 2;
  const worldMaxZ = Math.ceil((size.height - pan.y) / ppm) + 2;

  const gridLinesX: number[] = [];
  for (let gx = Math.floor(worldMinX * 2) / 2; gx <= worldMaxX; gx += 0.5) {
    gridLinesX.push(round2(gx));
  }
  const gridLinesZ: number[] = [];
  for (let gz = Math.floor(worldMinZ * 2) / 2; gz <= worldMaxZ; gz += 0.5) {
    gridLinesZ.push(round2(gz));
  }

  const wallT = project.wallThickness;
  const selectedRoom =
    selection?.kind === 'room'
      ? project.rooms.find((r) => r.id === selection.id) ?? null
      : null;

  const renderFurniture2D = (item: FurnitureItem) => {
    const isSel = selection?.kind === 'furniture' && selection.id === item.id;
    const hw = item.width / 2;
    const hd = item.depth / 2;

    return (
      <g
        key={item.id}
        transform={`translate(${item.x}, ${item.z}) rotate(${item.rotation})`}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect({ kind: 'furniture', id: item.id });
          const w = clientToWorld(e.clientX, e.clientY);
          dragRef.current = {
            kind: 'move-furniture',
            furnitureId: item.id,
            startWorldX: w.x,
            startWorldZ: w.z,
            origX: item.x,
            origZ: item.z,
          };
        }}
        className="cursor-grab active:cursor-grabbing"
      >
        {/* Selection halo */}
        {isSel && (
          <rect
            x={-hw - 0.06}
            y={-hd - 0.06}
            width={item.width + 0.12}
            height={item.depth + 0.12}
            rx={0.04}
            fill="rgba(37, 99, 235, 0.08)"
            stroke="#2563EB"
            strokeWidth={0.03}
            strokeDasharray="0.08 0.05"
          />
        )}

        {/* Base silhouette */}
        <rect
          x={-hw}
          y={-hd}
          width={item.width}
          height={item.depth}
          rx={item.kind === 'bathtub' ? 0.16 : 0.03}
          fill="#FFFFFF"
          stroke={isSel ? '#2563EB' : '#334155'}
          strokeWidth={0.025}
        />

        {item.kind === 'sofa' && (
          <>
            <rect
              x={-hw + 0.04}
              y={-hd + 0.04}
              width={item.width - 0.08}
              height={0.22}
              rx={0.02}
              fill="#E2E8F0"
              stroke="#475569"
              strokeWidth={0.015}
            />
            <rect
              x={-hw + 0.04}
              y={-hd + 0.04}
              width={0.18}
              height={item.depth - 0.08}
              rx={0.02}
              fill="#E2E8F0"
              stroke="#475569"
              strokeWidth={0.015}
            />
            <rect
              x={hw - 0.22}
              y={-hd + 0.04}
              width={0.18}
              height={item.depth - 0.08}
              rx={0.02}
              fill="#E2E8F0"
              stroke="#475569"
              strokeWidth={0.015}
            />
            <line
              x1={0}
              y1={-hd + 0.26}
              x2={0}
              y2={hd - 0.04}
              stroke="#94A3B8"
              strokeWidth={0.015}
            />
          </>
        )}

        {item.kind === 'bed' && (
          <>
            {/* Headboard */}
            <rect
              x={-hw}
              y={-hd}
              width={item.width}
              height={0.1}
              fill="#CBD5E1"
              stroke="#475569"
              strokeWidth={0.015}
            />
            {/* Two pillows */}
            <rect
              x={-hw + 0.12}
              y={-hd + 0.16}
              width={item.width / 2 - 0.18}
              height={0.36}
              rx={0.05}
              fill="#F8FAFC"
              stroke="#64748B"
              strokeWidth={0.015}
            />
            <rect
              x={0.06}
              y={-hd + 0.16}
              width={item.width / 2 - 0.18}
              height={0.36}
              rx={0.05}
              fill="#F8FAFC"
              stroke="#64748B"
              strokeWidth={0.015}
            />
            {/* Blanket fold */}
            <line
              x1={-hw}
              y1={0.05}
              x2={hw}
              y2={0.05}
              stroke="#64748B"
              strokeWidth={0.02}
            />
          </>
        )}

        {item.kind === 'kitchen_set' && (
          <>
            {/* Sink */}
            <rect
              x={-hw + 0.15}
              y={-hd + 0.1}
              width={0.5}
              height={item.depth - 0.2}
              rx={0.04}
              fill="#F1F5F9"
              stroke="#475569"
              strokeWidth={0.015}
            />
            <circle cx={-hw + 0.4} cy={0} r={0.03} fill="#475569" />
            {/* 4-burner stove */}
            <rect
              x={hw - 0.72}
              y={-hd + 0.08}
              width={0.56}
              height={item.depth - 0.16}
              rx={0.02}
              fill="#1E293B"
            />
            <circle cx={hw - 0.56} cy={-0.11} r={0.07} fill="none" stroke="#94A3B8" strokeWidth={0.015} />
            <circle cx={hw - 0.32} cy={-0.11} r={0.08} fill="none" stroke="#94A3B8" strokeWidth={0.015} />
            <circle cx={hw - 0.56} cy={0.11} r={0.08} fill="none" stroke="#94A3B8" strokeWidth={0.015} />
            <circle cx={hw - 0.32} cy={0.11} r={0.07} fill="none" stroke="#94A3B8" strokeWidth={0.015} />
          </>
        )}

        {item.kind === 'bathtub' && (
          <>
            <rect
              x={-hw + 0.09}
              y={-hd + 0.09}
              width={item.width - 0.18}
              height={item.depth - 0.18}
              rx={0.22}
              fill="#ECFEFF"
              stroke="#0891B2"
              strokeWidth={0.018}
            />
            <circle cx={-hw + 0.28} cy={0} r={0.035} fill="#0891B2" />
          </>
        )}

        {item.kind === 'toilet' && (
          <>
            <rect
              x={-hw + 0.02}
              y={-hd + 0.02}
              width={item.width - 0.04}
              height={0.18}
              rx={0.02}
              fill="#F1F5F9"
              stroke="#475569"
              strokeWidth={0.015}
            />
            <ellipse
              cx={0}
              cy={0.1}
              rx={item.width * 0.36}
              ry={item.depth * 0.3}
              fill="#FFFFFF"
              stroke="#475569"
              strokeWidth={0.015}
            />
          </>
        )}

        {item.kind === 'wardrobe' && (
          <>
            <line
              x1={-hw}
              y1={0}
              x2={hw}
              y2={0}
              stroke="#94A3B8"
              strokeWidth={0.015}
              strokeDasharray="0.08 0.06"
            />
            <line x1={0} y1={-hd} x2={0} y2={hd} stroke="#64748B" strokeWidth={0.018} />
          </>
        )}

        {(item.kind === 'table' || item.kind === 'desk') && (
          <>
            <rect
              x={-hw + 0.06}
              y={-hd + 0.06}
              width={item.width - 0.12}
              height={item.depth - 0.12}
              fill="none"
              stroke="#CBD5E1"
              strokeWidth={0.015}
            />
          </>
        )}
      </g>
    );
  };

  const renderOpening2D = (opening: Opening) => {
    const room = project.rooms.find((r) => r.id === opening.roomId);
    if (!room) return null;

    const isSel = selection?.kind === 'opening' && selection.id === opening.id;
    const wallLen = getWallLength(room, opening.wall);
    const offset = clampOpeningOffset(opening, wallLen);

    let x1 = 0;
    let y1 = 0;
    let angle = 0;

    if (opening.wall === 'north') {
      x1 = room.x + offset;
      y1 = room.z;
      angle = 0;
    } else if (opening.wall === 'south') {
      x1 = room.x + offset;
      y1 = room.z + room.depth;
      angle = 0;
    } else if (opening.wall === 'west') {
      x1 = room.x;
      y1 = room.z + offset;
      angle = 90;
    } else {
      x1 = room.x + room.width;
      y1 = room.z + offset;
      angle = 90;
    }

    const swingDir = opening.wall === 'north' || opening.wall === 'west' ? 1 : -1;

    return (
      <g
        key={opening.id}
        transform={`translate(${x1}, ${y1}) rotate(${angle})`}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect({ kind: 'opening', id: opening.id });
          const w = clientToWorld(e.clientX, e.clientY);
          dragRef.current = {
            kind: 'move-opening',
            openingId: opening.id,
            wall: opening.wall,
            wallLength: wallLen,
            startWorldX: w.x,
            startWorldZ: w.z,
            origOffset: offset,
          };
        }}
        className="cursor-pointer"
      >
        {/* Generous touch target along opening */}
        <rect
          x={-0.12}
          y={-0.28}
          width={opening.width + 0.24}
          height={0.56}
          fill="transparent"
        />

        {/* Wall gap mask */}
        <rect
          x={0}
          y={-wallT / 2 - 0.015}
          width={opening.width}
          height={wallT + 0.03}
          fill="#FFFFFF"
        />

        {opening.type === 'window' ? (
          <>
            <rect
              x={0}
              y={-wallT / 2}
              width={opening.width}
              height={wallT}
              fill="#E0F2FE"
              stroke={isSel ? '#2563EB' : '#0284C7'}
              strokeWidth={0.025}
            />
            <line
              x1={0}
              y1={0}
              x2={opening.width}
              y2={0}
              stroke={isSel ? '#2563EB' : '#0284C7'}
              strokeWidth={0.025}
            />
          </>
        ) : (
          <>
            {/* Door jambs */}
            <rect
              x={0}
              y={-wallT / 2}
              width={0.04}
              height={wallT}
              fill={isSel ? '#2563EB' : '#18202C'}
            />
            <rect
              x={opening.width - 0.04}
              y={-wallT / 2}
              width={0.04}
              height={wallT}
              fill={isSel ? '#2563EB' : '#18202C'}
            />
            {/* Door leaf */}
            <line
              x1={0.02}
              y1={0}
              x2={0.02}
              y2={swingDir * opening.width * 0.92}
              stroke={isSel ? '#2563EB' : '#18202C'}
              strokeWidth={0.04}
              strokeLinecap="round"
            />
            {/* Swing arc */}
            <path
              d={`M 0.02 ${swingDir * opening.width * 0.92} A ${opening.width * 0.92} ${
                opening.width * 0.92
              } 0 0 ${swingDir > 0 ? 0 : 1} ${opening.width - 0.02} 0`}
              fill="none"
              stroke={isSel ? '#2563EB' : '#64748B'}
              strokeWidth={0.02}
              strokeDasharray="0.07 0.05"
            />
          </>
        )}
      </g>
    );
  };

  // Architectural dimension line helper in world coords
  const renderDimensionLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    label: string,
    accent = false
  ) => {
    const color = accent ? '#2563EB' : '#475569';
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const isHorizontal = Math.abs(y2 - y1) < 0.001;
    const tick = 0.09;

    return (
      <g pointerEvents="none">
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={0.022} />
        {/* End ticks (45 deg architectural ticks) */}
        <line
          x1={x1 - tick}
          y1={y1 + tick}
          x2={x1 + tick}
          y2={y1 - tick}
          stroke={color}
          strokeWidth={0.028}
        />
        <line
          x1={x2 - tick}
          y1={y2 + tick}
          x2={x2 + tick}
          y2={y2 - tick}
          stroke={color}
          strokeWidth={0.028}
        />
        {/* Label pill background (clean opaque drafting cutout) */}
        <g
          transform={
            isHorizontal
              ? `translate(${mx}, ${my - 0.14})`
              : `translate(${mx - 0.15}, ${my}) rotate(-90)`
          }
        >
          <rect
            x={-0.46}
            y={-0.14}
            width={0.92}
            height={0.26}
            rx={0.04}
            fill={accent ? '#2563EB' : '#F6F7F9'}
          />
          <text
            x={0}
            y={0.04}
            textAnchor="middle"
            fontSize={0.18}
            fontWeight={600}
            fontFamily="JetBrains Mono, monospace"
            fill={accent ? '#FFFFFF' : '#18202C'}
          >
            {label}
          </text>
        </g>
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-[#F6F7F9] select-none touch-none"
      onWheel={handleWheel}
    >
      <svg
        ref={svgExportRef}
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        className="block w-full h-full"
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <rect width={size.width} height={size.height} fill="#F6F7F9" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${ppm})`}>
          {/* Architectural Grid */}
          <g pointerEvents="none">
            {gridLinesX.map((gx) => {
              const isMajor = Math.abs(gx % 1) < 0.01;
              return (
                <line
                  key={`gx-${gx}`}
                  x1={gx}
                  y1={worldMinZ}
                  x2={gx}
                  y2={worldMaxZ}
                  stroke={isMajor ? '#DCE2EB' : '#EAEFF5'}
                  strokeWidth={isMajor ? 0.02 : 0.012}
                />
              );
            })}
            {gridLinesZ.map((gz) => {
              const isMajor = Math.abs(gz % 1) < 0.01;
              return (
                <line
                  key={`gz-${gz}`}
                  x1={worldMinX}
                  y1={gz}
                  x2={worldMaxX}
                  y2={gz}
                  stroke={isMajor ? '#DCE2EB' : '#EAEFF5'}
                  strokeWidth={isMajor ? 0.02 : 0.012}
                />
              );
            })}
          </g>

          {/* Rooms Floor Fills & Walls */}
          {project.rooms.map((room) => {
            const meta = ROOM_TYPE_META[room.type];
            const isSel = selection?.kind === 'room' && selection.id === room.id;
            const area = getRoomArea(room);

            return (
              <g
                key={room.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'room', id: room.id });
                  const w = clientToWorld(e.clientX, e.clientY);
                  dragRef.current = {
                    kind: 'move-room',
                    roomId: room.id,
                    startWorldX: w.x,
                    startWorldZ: w.z,
                    origX: room.x,
                    origZ: room.z,
                  };
                }}
                className="cursor-move"
              >
                {/* Room floor */}
                <rect
                  x={room.x}
                  y={room.z}
                  width={room.width}
                  height={room.depth}
                  fill={meta.fill2d}
                  stroke={isSel ? '#2563EB' : '#18202C'}
                  strokeWidth={wallT}
                  strokeLinejoin="miter"
                />

                {/* Inner crisp wall outline when selected */}
                {isSel && (
                  <rect
                    x={room.x + wallT / 2}
                    y={room.z + wallT / 2}
                    width={Math.max(0.2, room.width - wallT)}
                    height={Math.max(0.2, room.depth - wallT)}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth={0.03}
                    strokeDasharray="0.1 0.06"
                    pointerEvents="none"
                  />
                )}
              </g>
            );
          })}

          {/* Openings (Doors & Windows) rendered over walls */}
          {project.openings.map(renderOpening2D)}

          {/* Furniture */}
          {project.furniture.map(renderFurniture2D)}

          {/* Room Labels (on top of floor/furniture subtly framed) */}
          {project.rooms.map((room) => {
            const isSel = selection?.kind === 'room' && selection.id === room.id;
            const area = getRoomArea(room);
            const cx = room.x + room.width / 2;
            const cz = room.z + room.depth / 2;
            const compact = room.width < 1.9 || room.depth < 1.6;

            return (
              <g key={`lbl-${room.id}`} pointerEvents="none">
                <rect
                  x={cx - (compact ? 0.62 : 0.85)}
                  y={cz - (compact ? 0.22 : 0.34)}
                  width={compact ? 1.24 : 1.7}
                  height={compact ? 0.44 : 0.68}
                  rx={0.08}
                  fill="rgba(255,255,255,0.88)"
                  stroke={isSel ? 'rgba(37, 99, 235, 0.35)' : 'rgba(24,32,44,0.1)'}
                  strokeWidth={0.015}
                />
                <text
                  x={cx}
                  y={cz - (compact ? 0.02 : 0.08)}
                  textAnchor="middle"
                  fontSize={compact ? 0.15 : 0.18}
                  fontWeight={700}
                  fill="#18202C"
                >
                  {room.name}
                </text>
                <text
                  x={cx}
                  y={cz + (compact ? 0.15 : 0.12)}
                  textAnchor="middle"
                  fontSize={compact ? 0.13 : 0.15}
                  fontWeight={600}
                  fontFamily="JetBrains Mono, monospace"
                  fill={isSel ? '#2563EB' : '#475569'}
                >
                  {area.toFixed(1)} м²
                </text>
                {!compact && (
                  <text
                    x={cx}
                    y={cz + 0.29}
                    textAnchor="middle"
                    fontSize={0.12}
                    fontFamily="JetBrains Mono, monospace"
                    fill="#64748B"
                  >
                    {room.width.toFixed(2)} × {room.depth.toFixed(2)} м
                  </text>
                )}
              </g>
            );
          })}

          {/* Overall Apartment Dimension Lines */}
          {showDimensions && project.rooms.length > 0 && (
            <g pointerEvents="none">
              {/* Top overall width */}
              <line
                x1={bounds.minX}
                y1={bounds.minZ}
                x2={bounds.minX}
                y2={bounds.minZ - 0.65}
                stroke="#CBD5E1"
                strokeWidth={0.015}
              />
              <line
                x1={bounds.maxX}
                y1={bounds.minZ}
                x2={bounds.maxX}
                y2={bounds.minZ - 0.65}
                stroke="#CBD5E1"
                strokeWidth={0.015}
              />
              {renderDimensionLine(
                bounds.minX,
                bounds.minZ - 0.52,
                bounds.maxX,
                bounds.minZ - 0.52,
                `${bounds.width.toFixed(2)} м`,
                false
              )}

              {/* Left overall depth */}
              <line
                x1={bounds.minX}
                y1={bounds.minZ}
                x2={bounds.minX - 0.65}
                y2={bounds.minZ}
                stroke="#CBD5E1"
                strokeWidth={0.015}
              />
              <line
                x1={bounds.minX}
                y1={bounds.maxZ}
                x2={bounds.minX - 0.65}
                y2={bounds.maxZ}
                stroke="#CBD5E1"
                strokeWidth={0.015}
              />
              {renderDimensionLine(
                bounds.minX - 0.52,
                bounds.minZ,
                bounds.minX - 0.52,
                bounds.maxZ,
                `${bounds.depth.toFixed(2)} м`,
                false
              )}
            </g>
          )}

          {/* Selected Room Live Dimension Lines & Resize Handles */}
          {selectedRoom && (
            <g>
              {showDimensions && (
                <>
                  {renderDimensionLine(
                    selectedRoom.x,
                    selectedRoom.z + selectedRoom.depth + 0.38,
                    selectedRoom.x + selectedRoom.width,
                    selectedRoom.z + selectedRoom.depth + 0.38,
                    `${selectedRoom.width.toFixed(2)} м`,
                    true
                  )}
                  {renderDimensionLine(
                    selectedRoom.x + selectedRoom.width + 0.38,
                    selectedRoom.z,
                    selectedRoom.x + selectedRoom.width + 0.38,
                    selectedRoom.z + selectedRoom.depth,
                    `${selectedRoom.depth.toFixed(2)} м`,
                    true
                  )}
                </>
              )}

              {/* Resize handles (touch-friendly 44px hitboxes in screen space) */}
              {(
                [
                  {
                    edge: 'n',
                    cx: selectedRoom.x + selectedRoom.width / 2,
                    cy: selectedRoom.z,
                    cursor: 'ns-resize',
                  },
                  {
                    edge: 's',
                    cx: selectedRoom.x + selectedRoom.width / 2,
                    cy: selectedRoom.z + selectedRoom.depth,
                    cursor: 'ns-resize',
                  },
                  {
                    edge: 'w',
                    cx: selectedRoom.x,
                    cy: selectedRoom.z + selectedRoom.depth / 2,
                    cursor: 'ew-resize',
                  },
                  {
                    edge: 'e',
                    cx: selectedRoom.x + selectedRoom.width,
                    cy: selectedRoom.z + selectedRoom.depth / 2,
                    cursor: 'ew-resize',
                  },
                  {
                    edge: 'se',
                    cx: selectedRoom.x + selectedRoom.width,
                    cy: selectedRoom.z + selectedRoom.depth,
                    cursor: 'nwse-resize',
                  },
                ] as const
              ).map((h) => {
                const hitRadius = 22 / ppm;
                const visSize = (h.edge === 'se' ? 12 : 10) / ppm;
                return (
                  <g
                    key={h.edge}
                    style={{ cursor: h.cursor }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const w = clientToWorld(e.clientX, e.clientY);
                      dragRef.current = {
                        kind: 'resize-room',
                        roomId: selectedRoom.id,
                        edge: h.edge,
                        startWorldX: w.x,
                        startWorldZ: w.z,
                        origRoom: { ...selectedRoom },
                      };
                    }}
                  >
                    <circle cx={h.cx} cy={h.cy} r={hitRadius} fill="transparent" />
                    <rect
                      x={h.cx - visSize / 2}
                      y={h.cy - visSize / 2}
                      width={visSize}
                      height={visSize}
                      rx={visSize * 0.25}
                      fill="#2563EB"
                      stroke="#FFFFFF"
                      strokeWidth={2 / ppm}
                    />
                  </g>
                );
              })}
            </g>
          )}
        </g>
      </svg>

      {/* Bottom-left Scale Bar & Dimension Toggle */}
      <div className="absolute left-3 bottom-3 flex items-center gap-2 pointer-events-auto">
        <div className="bg-white/95 border border-[#E2E6EC] rounded-xl px-3 py-2 shadow-sm flex items-center gap-2.5">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[#64748B] font-mono-tabular leading-none">
              Масштаб 1 м
            </span>
            <div
              className="h-1.5 border-x-2 border-b-2 border-[#18202C]"
              style={{ width: `${Math.round(ppm)}px` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowDimensions((v) => !v)}
          className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 shadow-sm ${
            showDimensions
              ? 'bg-[#18202C] text-white border-[#18202C]'
              : 'bg-white text-[#18202C] border-[#E2E6EC] hover:bg-slate-50'
          }`}
          title="Показать или скрыть размерные линии"
        >
          <Ruler className="w-4 h-4" />
          <span className="hidden sm:inline">Размеры</span>
        </button>
      </div>

      {/* Bottom-right Zoom Controls (44px+ touch targets) */}
      <div className="absolute right-3 bottom-3 flex items-center gap-1.5 bg-white/95 border border-[#E2E6EC] rounded-xl p-1 shadow-sm pointer-events-auto">
        <button
          type="button"
          onClick={() => zoomAtCenter(0.82)}
          className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#18202C] hover:bg-slate-100 active:bg-slate-200 transition-colors"
          aria-label="Уменьшить масштаб"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={fitToView}
          className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#18202C] hover:bg-slate-100 active:bg-slate-200 transition-colors"
          aria-label="Центрировать чертеж"
          title="По размеру экрана"
        >
          <LocateFixed className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomAtCenter(1.22)}
          className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#18202C] hover:bg-slate-100 active:bg-slate-200 transition-colors"
          aria-label="Увеличить масштаб"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
