import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Columns2,
  FolderOpen,
  Layers2,
  PlusCircle,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { Blueprint2D } from './components/Blueprint2D';
import { InspectorPanel } from './components/InspectorPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PresetsModal } from './components/PresetsModal';
import { Viewport3D } from './components/Viewport3D';
import {
  APARTMENT_PRESETS,
  FURNITURE_CATALOG,
  ROOM_TYPE_META,
} from './data/presets';
import {
  ApartmentProject,
  FurnitureItem,
  FurnitureKind,
  Opening,
  OpeningType,
  Room,
  RoomType,
  SelectionTarget,
  ViewMode,
  WallSide,
} from './types/apartment';
import {
  clampOpeningOffset,
  cloneProject,
  createId,
  getProjectBounds,
  getTotalArea,
  getWallLength,
  round2,
} from './utils/geometry';

const STORAGE_KEY = 'prostor-apartment-project-v1';

function loadInitialProject(): ApartmentProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ApartmentProject;
      if (parsed && Array.isArray(parsed.rooms) && parsed.rooms.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default preset
  }
  return cloneProject(APARTMENT_PRESETS[0].project);
}

export default function App() {
  const [project, setProject] = useState<ApartmentProject>(loadInitialProject);
  const [history, setHistory] = useState<ApartmentProject[]>([]);
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1180 ? 'split' : '2d'
  );
  const [presetsOpen, setPresetsOpen] = useState(false);

  // Mobile bottom sheet state
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileInspectorTab, setMobileInspectorTab] = useState<'properties' | 'add'>('properties');

  const svgExportRef = useRef<SVGSVGElement | null>(null);
  const lastHistoryPushRef = useRef<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota errors
    }
  }, [project]);

  const commitProject = useCallback(
    (updater: (prev: ApartmentProject) => ApartmentProject, recordHistory = true) => {
      setProject((prev) => {
        if (recordHistory) {
          const now = Date.now();
          if (now - lastHistoryPushRef.current > 450) {
            lastHistoryPushRef.current = now;
            setHistory((h) => [...h.slice(-19), cloneProject(prev)]);
          }
        }
        return updater(prev);
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setProject(previous);
      setSelection(null);
      return h.slice(0, -1);
    });
  }, []);

  const handleUpdateProject = useCallback(
    (patch: Partial<ApartmentProject>) => {
      commitProject((prev) => ({ ...prev, ...patch }));
    },
    [commitProject]
  );

  const handleUpdateRoom = useCallback(
    (roomId: string, patch: Partial<Room>) => {
      commitProject((prev) => {
        const rooms = prev.rooms.map((r) => {
          if (r.id !== roomId) return r;
          const updated = { ...r, ...patch };
          if (patch.type && !patch.name) {
            // Keep custom name unless untouched
          }
          return updated;
        });
        const targetRoom = rooms.find((r) => r.id === roomId);
        const openings = targetRoom
          ? prev.openings.map((op) => {
              if (op.roomId !== roomId) return op;
              const wallLen = getWallLength(targetRoom, op.wall);
              const nextWidth = Math.min(op.width, Math.max(0.5, wallLen - 0.2));
              return {
                ...op,
                width: nextWidth,
                offset: clampOpeningOffset({ offset: op.offset, width: nextWidth }, wallLen),
              };
            })
          : prev.openings;
        return { ...prev, rooms, openings };
      });
    },
    [commitProject]
  );

  const handleDeleteRoom = useCallback(
    (roomId: string) => {
      commitProject((prev) => ({
        ...prev,
        rooms: prev.rooms.filter((r) => r.id !== roomId),
        openings: prev.openings.filter((o) => o.roomId !== roomId),
      }));
      setSelection(null);
    },
    [commitProject]
  );

  const handleDuplicateRoom = useCallback(
    (roomId: string) => {
      const newId = createId('room');
      commitProject((prev) => {
        const src = prev.rooms.find((r) => r.id === roomId);
        if (!src) return prev;
        const copy: Room = {
          ...src,
          id: newId,
          name: `${src.name} (копия)`,
          x: round2(src.x + src.width),
        };
        return { ...prev, rooms: [...prev.rooms, copy] };
      });
      setSelection({ kind: 'room', id: newId });
    },
    [commitProject]
  );

  const handleAddRoom = useCallback(
    (type: RoomType) => {
      const meta = ROOM_TYPE_META[type];
      const newId = createId('room');
      commitProject((prev) => {
        const bounds = getProjectBounds(prev.rooms);
        const defaultW = type === 'bathroom' ? 2.2 : type === 'balcony' ? 3.0 : 3.6;
        const defaultD = type === 'bathroom' ? 2.0 : type === 'balcony' ? 1.2 : 3.2;
        const newRoom: Room = {
          id: newId,
          name: meta.label,
          type,
          x: prev.rooms.length === 0 ? 0 : round2(bounds.maxX),
          z: prev.rooms.length === 0 ? 0 : round2(bounds.minZ),
          width: defaultW,
          depth: defaultD,
          floorMaterial: meta.defaultFloor,
        };
        return { ...prev, rooms: [...prev.rooms, newRoom] };
      });
      setSelection({ kind: 'room', id: newId });
    },
    [commitProject]
  );

  const handleAddOpening = useCallback(
    (roomId: string, wall: WallSide, type: OpeningType) => {
      const newId = createId('op');
      commitProject((prev) => {
        const room = prev.rooms.find((r) => r.id === roomId);
        if (!room) return prev;
        const wallLen = getWallLength(room, wall);
        const width = Math.min(type === 'door' ? 0.9 : 1.5, Math.max(0.6, wallLen - 0.3));
        const offset = clampOpeningOffset({ offset: (wallLen - width) / 2, width }, wallLen);
        const newOp: Opening = {
          id: newId,
          roomId,
          wall,
          type,
          offset,
          width: round2(width),
          height: type === 'door' ? 2.1 : 1.5,
          sillHeight: type === 'door' ? 0 : 0.85,
        };
        return { ...prev, openings: [...prev.openings, newOp] };
      });
      setSelection({ kind: 'opening', id: newId });
    },
    [commitProject]
  );

  const handleUpdateOpening = useCallback(
    (openingId: string, patch: Partial<Opening>) => {
      commitProject((prev) => ({
        ...prev,
        openings: prev.openings.map((o) => {
          if (o.id !== openingId) return o;
          const next = { ...o, ...patch };
          const room = prev.rooms.find((r) => r.id === next.roomId);
          if (room) {
            const wallLen = getWallLength(room, next.wall);
            next.offset = clampOpeningOffset(next, wallLen);
          }
          return next;
        }),
      }));
    },
    [commitProject]
  );

  const handleDeleteOpening = useCallback(
    (openingId: string) => {
      commitProject((prev) => ({
        ...prev,
        openings: prev.openings.filter((o) => o.id !== openingId),
      }));
      setSelection(null);
    },
    [commitProject]
  );

  const handleAddFurniture = useCallback(
    (kind: FurnitureKind) => {
      const catalogItem = FURNITURE_CATALOG.find((f) => f.kind === kind);
      if (!catalogItem) return;
      const newId = createId('furn');
      commitProject((prev) => {
        let cx = 2;
        let cz = 2;
        if (selection?.kind === 'room') {
          const r = prev.rooms.find((rm) => rm.id === selection.id);
          if (r) {
            cx = round2(r.x + r.width / 2);
            cz = round2(r.z + r.depth / 2);
          }
        } else {
          const b = getProjectBounds(prev.rooms);
          cx = round2(b.centerX);
          cz = round2(b.centerZ);
        }
        const item: FurnitureItem = {
          id: newId,
          kind: catalogItem.kind,
          name: catalogItem.name,
          x: cx,
          z: cz,
          width: catalogItem.width,
          depth: catalogItem.depth,
          rotation: 0,
        };
        return { ...prev, furniture: [...prev.furniture, item] };
      });
      setSelection({ kind: 'furniture', id: newId });
    },
    [commitProject, selection]
  );

  const handleUpdateFurniture = useCallback(
    (furnitureId: string, patch: Partial<FurnitureItem>) => {
      commitProject((prev) => ({
        ...prev,
        furniture: prev.furniture.map((f) =>
          f.id === furnitureId ? { ...f, ...patch } : f
        ),
      }));
    },
    [commitProject]
  );

  const handleDeleteFurniture = useCallback(
    (furnitureId: string) => {
      commitProject((prev) => ({
        ...prev,
        furniture: prev.furniture.filter((f) => f.id !== furnitureId),
      }));
      setSelection(null);
    },
    [commitProject]
  );

  const handleSelectPreset = useCallback((presetProj: ApartmentProject) => {
    setHistory((h) => [...h.slice(-19), cloneProject(project)]);
    setProject(cloneProject(presetProj));
    setSelection(null);
  }, [project]);

  const handleExportSvg = useCallback(() => {
    const svgEl = svgExportRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name || 'plan-kvartiry'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }, [project.name]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name || 'proekt-kvartiry'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [project]);

  const totalArea = useMemo(() => getTotalArea(project.rooms), [project.rooms]);

  const selectionLabel = useMemo(() => {
    if (!selection) return 'Параметры';
    if (selection.kind === 'room') {
      const r = project.rooms.find((x) => x.id === selection.id);
      return r ? r.name : 'Комната';
    }
    if (selection.kind === 'opening') {
      const o = project.openings.find((x) => x.id === selection.id);
      return o?.type === 'window' ? 'Окно' : 'Дверь';
    }
    const f = project.furniture.find((x) => x.id === selection.id);
    return f ? f.name : 'Мебель';
  }, [project.furniture, project.openings, project.rooms, selection]);

  const inspectorProps = {
    project,
    selection,
    onSelect: setSelection,
    onUpdateProject: handleUpdateProject,
    onUpdateRoom: handleUpdateRoom,
    onDeleteRoom: handleDeleteRoom,
    onDuplicateRoom: handleDuplicateRoom,
    onAddRoom: handleAddRoom,
    onAddOpening: handleAddOpening,
    onUpdateOpening: handleUpdateOpening,
    onDeleteOpening: handleDeleteOpening,
    onAddFurniture: handleAddFurniture,
    onUpdateFurniture: handleUpdateFurniture,
    onDeleteFurniture: handleDeleteFurniture,
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#F6F7F9] text-[#18202C] overflow-hidden">
      <OfflineIndicator />
      {/* TOP BAR: Compact on mobile (48px), Clean 3-zone on desktop */}
      <header className="h-12 md:h-14 px-3 md:px-5 bg-white border-b border-[#E2E6EC] flex items-center justify-between gap-4 shrink-0 z-30">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-base md:text-lg font-bold tracking-tight text-[#18202C] whitespace-nowrap shrink-0">
            Простор
          </span>
          <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs md:text-sm font-semibold font-mono-tabular text-[#2563EB] whitespace-nowrap shrink-0">
            {totalArea.toFixed(1)} м²
          </span>
          <span className="hidden lg:inline text-xs text-[#64748B] truncate max-w-[220px]">
            {project.name}
          </span>
        </div>

        {/* Zone 2: Desktop View Switcher */}
        <nav
          className="hidden md:flex items-center gap-1 p-1 bg-[#F1F4F8] rounded-xl shrink-0"
          aria-label="Режим просмотра"
        >
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewMode === '2d'
                ? 'bg-white text-[#18202C] shadow-sm'
                : 'text-[#64748B] hover:text-[#18202C]'
            }`}
          >
            <Layers2 className="w-3.5 h-3.5" />
            <span>2D Чертёж</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewMode === '3d'
                ? 'bg-white text-[#18202C] shadow-sm'
                : 'text-[#64748B] hover:text-[#18202C]'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>3D Объём</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'split'
                ? 'bg-white text-[#18202C] shadow-sm'
                : 'text-[#64748B] hover:text-[#18202C]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>2D + 3D</span>
          </button>
        </nav>

        {/* Zone 3: Actions (Install PWA + Undo + Presets & Export) */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          {history.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl border border-[#E2E6EC] hover:bg-slate-50 text-xs font-medium text-[#18202C] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              title="Отменить последнее действие"
            >
              <Undo2 className="w-4 h-4" />
              <span className="hidden lg:inline">Отменить</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPresetsOpen(true)}
            className="min-h-[38px] px-3 md:px-4 rounded-xl bg-[#18202C] hover:bg-[#273244] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Планировки</span>
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Desktop Left Inspector Sidebar */}
        <aside className="hidden md:block w-[320px] border-r border-[#E2E6EC] bg-white shrink-0 h-full overflow-hidden">
          <InspectorPanel {...inspectorProps} />
        </aside>

        {/* Viewport(s) */}
        <main className="flex-1 flex min-w-0 min-h-0 relative">
          {/* 2D Blueprint Pane */}
          {(viewMode === '2d' || viewMode === 'split') && (
            <section
              className={`relative h-full min-w-0 ${
                viewMode === 'split'
                  ? 'w-1/2 border-r border-[#E2E6EC]'
                  : 'w-full'
              }`}
              aria-label="2D чертёж квартиры"
            >
              <Blueprint2D
                project={project}
                selection={selection}
                onSelect={setSelection}
                onUpdateRoom={handleUpdateRoom}
                onUpdateOpening={handleUpdateOpening}
                onUpdateFurniture={handleUpdateFurniture}
                svgExportRef={svgExportRef}
              />
            </section>
          )}

          {/* 3D Volume Pane */}
          {(viewMode === '3d' || viewMode === 'split') && (
            <section
              className={`relative h-full min-w-0 ${
                viewMode === 'split' ? 'w-1/2' : 'w-full'
              }`}
              aria-label="3D объём квартиры"
            >
              <Viewport3D
                project={project}
                selection={selection}
                onSelect={setSelection}
              />
            </section>
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR (Thumb Zone, <= 56px + safe area) */}
      <nav
        className="md:hidden bg-white border-t border-[#E2E6EC] grid grid-cols-4 items-center h-14 pb-safe shrink-0 z-30"
        aria-label="Мобильное управление"
      >
        <button
          type="button"
          onClick={() => {
            setViewMode('2d');
            setMobileSheetOpen(false);
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
            viewMode === '2d' && !mobileSheetOpen
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          }`}
        >
          <Layers2 className="w-5 h-5" />
          <span className="text-[11px] font-semibold">2D План</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('3d');
            setMobileSheetOpen(false);
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
            viewMode === '3d' && !mobileSheetOpen
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          }`}
        >
          <Box className="w-5 h-5" />
          <span className="text-[11px] font-semibold">3D Объём</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileInspectorTab('add');
            setMobileSheetOpen(true);
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
            mobileSheetOpen && mobileInspectorTab === 'add'
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          }`}
        >
          <PlusCircle className="w-5 h-5" />
          <span className="text-[11px] font-semibold">Добавить</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileInspectorTab('properties');
            setMobileSheetOpen(true);
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
            (mobileSheetOpen && mobileInspectorTab === 'properties') || selection
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="text-[11px] font-semibold truncate max-w-[78px]">
            {selectionLabel}
          </span>
        </button>
      </nav>

      {/* MOBILE BOTTOM SHEET FOR EDITING & ADDING */}
      {mobileSheetOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/45 flex items-end"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl border-t border-[#E2E6EC] h-[78dvh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle + Header */}
            <div className="pt-2.5 pb-2 px-4 border-b border-[#E2E6EC] flex items-center justify-between shrink-0">
              <div className="w-10" />
              <div className="w-10 h-1.5 rounded-full bg-[#CBD5E1]" />
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#475569] hover:bg-slate-100"
                aria-label="Закрыть панель"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
              <InspectorPanel
                {...inspectorProps}
                activeTab={mobileInspectorTab}
                onTabChange={setMobileInspectorTab}
              />
            </div>
          </div>
        </div>
      )}

      {/* PRESETS & EXPORT MODAL */}
      <PresetsModal
        open={presetsOpen}
        currentProject={project}
        onClose={() => setPresetsOpen(false)}
        onSelectPreset={handleSelectPreset}
        onExportSvg={handleExportSvg}
        onExportJson={handleExportJson}
        onImportJson={(proj) => {
          setHistory((h) => [...h.slice(-19), cloneProject(project)]);
          setProject(proj);
          setSelection(null);
        }}
      />
    </div>
  );
}
