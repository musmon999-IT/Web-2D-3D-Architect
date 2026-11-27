import React, { useState } from 'react';
import {
  Copy,
  DoorOpen,
  Minus,
  Plus,
  RotateCw,
  SquarePlus,
  Trash2,
} from 'lucide-react';
import {
  FLOOR_MATERIAL_META,
  FURNITURE_CATALOG,
  ROOM_TYPE_META,
  WALL_COLOR_META,
} from '../data/presets';
import {
  ApartmentProject,
  FloorMaterial,
  FurnitureItem,
  FurnitureKind,
  Opening,
  OpeningType,
  Room,
  RoomType,
  SelectionTarget,
  WallColor,
  WallSide,
} from '../types/apartment';
import {
  clampOpeningOffset,
  getLivingArea,
  getRoomArea,
  getRoomPerimeter,
  getTotalArea,
  getWallLength,
  round2,
  WALL_SIDE_LABELS,
} from '../utils/geometry';

interface InspectorPanelProps {
  project: ApartmentProject;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onUpdateProject: (patch: Partial<ApartmentProject>) => void;
  onUpdateRoom: (roomId: string, patch: Partial<Room>) => void;
  onDeleteRoom: (roomId: string) => void;
  onDuplicateRoom: (roomId: string) => void;
  onAddRoom: (type: RoomType) => void;
  onAddOpening: (roomId: string, wall: WallSide, type: OpeningType) => void;
  onUpdateOpening: (openingId: string, patch: Partial<Opening>) => void;
  onDeleteOpening: (openingId: string) => void;
  onAddFurniture: (kind: FurnitureKind) => void;
  onUpdateFurniture: (furnitureId: string, patch: Partial<FurnitureItem>) => void;
  onDeleteFurniture: (furnitureId: string) => void;
  activeTab?: 'properties' | 'add';
  onTabChange?: (tab: 'properties' | 'add') => void;
}

interface NumberStepperProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
}

const NumberStepper: React.FC<NumberStepperProps> = ({
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
}) => {
  const clamp = (n: number) => round2(Math.min(max, Math.max(min, n)));

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#475569]">{label}</span>
        <span className="text-xs font-mono-tabular text-[#64748B]">{unit}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(clamp(value - step))}
          className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E6EC] bg-white hover:bg-slate-50 active:bg-slate-100 flex items-center justify-center text-[#18202C] transition-colors shrink-0"
          aria-label={`Уменьшить ${label}`}
        >
          <Minus className="w-4 h-4" />
        </button>
        <input
          type="number"
          step={step}
          min={min}
          max={max}
          value={Number(value.toFixed(2))}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            if (!Number.isNaN(parsed)) onChange(clamp(parsed));
          }}
          className="w-full min-h-[44px] px-2.5 text-center font-mono-tabular text-sm font-semibold text-[#18202C] bg-white border border-[#E2E6EC] rounded-xl focus:outline-none focus:border-[#2563EB]"
        />
        <button
          type="button"
          onClick={() => onChange(clamp(value + step))}
          className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E6EC] bg-white hover:bg-slate-50 active:bg-slate-100 flex items-center justify-center text-[#18202C] transition-colors shrink-0"
          aria-label={`Увеличить ${label}`}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  selection,
  onSelect,
  onUpdateProject,
  onUpdateRoom,
  onDeleteRoom,
  onDuplicateRoom,
  onAddRoom,
  onAddOpening,
  onUpdateOpening,
  onDeleteOpening,
  onAddFurniture,
  onUpdateFurniture,
  onDeleteFurniture,
  activeTab: externalTab,
  onTabChange,
}) => {
  const [internalTab, setInternalTab] = useState<'properties' | 'add'>('properties');
  const tab = externalTab ?? internalTab;
  const setTab = onTabChange ?? setInternalTab;

  const [newOpeningWall, setNewOpeningWall] = useState<WallSide>('north');

  const selectedRoom =
    selection?.kind === 'room'
      ? project.rooms.find((r) => r.id === selection.id) ?? null
      : null;

  const selectedOpening =
    selection?.kind === 'opening'
      ? project.openings.find((o) => o.id === selection.id) ?? null
      : null;

  const selectedFurniture =
    selection?.kind === 'furniture'
      ? project.furniture.find((f) => f.id === selection.id) ?? null
      : null;

  const totalArea = getTotalArea(project.rooms);
  const livingArea = getLivingArea(project.rooms);

  return (
    <div className="flex flex-col h-full bg-white text-[#18202C]">
      {/* Segmented Control: Параметры vs Добавить */}
      <div className="p-3 border-b border-[#E2E6EC] shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F4F8] rounded-xl">
          <button
            type="button"
            onClick={() => setTab('properties')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'properties'
                ? 'bg-white text-[#18202C] shadow-sm'
                : 'text-[#64748B] hover:text-[#18202C]'
            }`}
          >
            Параметры
          </button>
          <button
            type="button"
            onClick={() => setTab('add')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'add'
                ? 'bg-white text-[#18202C] shadow-sm'
                : 'text-[#64748B] hover:text-[#18202C]'
            }`}
          >
            Добавить объект
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {tab === 'add' ? (
          <>
            <div>
              <h3 className="text-sm font-bold text-[#18202C] mb-2.5">
                Добавить помещение
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(ROOM_TYPE_META) as RoomType[]).map((rt) => {
                  const meta = ROOM_TYPE_META[rt];
                  return (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => {
                        onAddRoom(rt);
                        setTab('properties');
                      }}
                      className="min-h-[46px] px-3 py-2 rounded-xl border border-[#E2E6EC] bg-white hover:border-[#2563EB] hover:bg-[#F8FAFF] active:bg-[#EFF6FF] text-left transition-colors flex items-center gap-2"
                    >
                      <span
                        className="w-3 h-3 rounded-sm border shrink-0"
                        style={{
                          backgroundColor: meta.fill2d,
                          borderColor: meta.stroke2d,
                        }}
                      />
                      <span className="text-xs font-semibold text-[#18202C] truncate">
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#E2E6EC] pt-4">
              <h3 className="text-sm font-bold text-[#18202C] mb-1">
                Окна и двери
              </h3>
              <p className="text-xs text-[#64748B] mb-3">
                {selectedRoom
                  ? `Будет добавлено в: ${selectedRoom.name}`
                  : 'Выберите комнату на чертеже, чтобы добавить проём'}
              </p>

              {selectedRoom && (
                <div className="space-y-2.5">
                  <select
                    value={newOpeningWall}
                    onChange={(e) => setNewOpeningWall(e.target.value as WallSide)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] bg-white text-sm font-medium text-[#18202C] focus:outline-none focus:border-[#2563EB]"
                  >
                    {(Object.keys(WALL_SIDE_LABELS) as WallSide[]).map((w) => (
                      <option key={w} value={w}>
                        Стена: {WALL_SIDE_LABELS[w]}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onAddOpening(selectedRoom.id, newOpeningWall, 'door');
                        setTab('properties');
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#18202C] text-white text-xs font-semibold hover:bg-[#273244] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <DoorOpen className="w-4 h-4" />
                      <span>Дверь</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAddOpening(selectedRoom.id, newOpeningWall, 'window');
                        setTab('properties');
                      }}
                      className="min-h-[44px] px-3 rounded-xl border border-[#2563EB] text-[#2563EB] bg-white hover:bg-[#EFF6FF] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <SquarePlus className="w-4 h-4" />
                      <span>Окно</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[#E2E6EC] pt-4">
              <h3 className="text-sm font-bold text-[#18202C] mb-2.5">
                Мебель и сантехника
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {FURNITURE_CATALOG.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => {
                      onAddFurniture(item.kind);
                      setTab('properties');
                    }}
                    className="min-h-[48px] px-3 py-2 rounded-xl border border-[#E2E6EC] bg-white hover:border-[#2563EB] hover:bg-[#F8FAFF] text-left transition-colors"
                  >
                    <div className="text-xs font-semibold text-[#18202C] truncate">
                      {item.name}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#64748B]">
                      {item.width.toFixed(1)} × {item.depth.toFixed(1)} м
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : selectedRoom ? (
          /* ROOM INSPECTOR */
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs text-[#64748B]">Выбранная комната</div>
                <h2 className="text-base font-bold text-[#18202C]">
                  {selectedRoom.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelect(null)}
                className="text-xs font-medium text-[#2563EB] hover:underline py-1 px-2"
              >
                К квартире
              </button>
            </div>

            {/* Room Metrics */}
            <div className="grid grid-cols-2 gap-3 py-3 border-y border-[#E2E6EC]">
              <div>
                <div className="text-[11px] text-[#64748B]">Площадь (S)</div>
                <div className="text-lg font-bold font-mono-tabular text-[#2563EB]">
                  {getRoomArea(selectedRoom).toFixed(2)} м²
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Периметр (P)</div>
                <div className="text-lg font-bold font-mono-tabular text-[#18202C]">
                  {getRoomPerimeter(selectedRoom).toFixed(2)} м
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Название
                </label>
                <input
                  type="text"
                  value={selectedRoom.name}
                  onChange={(e) =>
                    onUpdateRoom(selectedRoom.id, { name: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] text-sm font-medium text-[#18202C] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Назначение помещения
                </label>
                <select
                  value={selectedRoom.type}
                  onChange={(e) =>
                    onUpdateRoom(selectedRoom.id, {
                      type: e.target.value as RoomType,
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] bg-white text-sm font-medium text-[#18202C] focus:outline-none focus:border-[#2563EB]"
                >
                  {(Object.keys(ROOM_TYPE_META) as RoomType[]).map((rt) => (
                    <option key={rt} value={rt}>
                      {ROOM_TYPE_META[rt].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <NumberStepper
                label="Ширина (по оси X)"
                value={selectedRoom.width}
                unit="м"
                min={1.0}
                max={16.0}
                step={0.1}
                onChange={(width) => onUpdateRoom(selectedRoom.id, { width })}
              />
              <NumberStepper
                label="Длина (по оси Y)"
                value={selectedRoom.depth}
                unit="м"
                min={1.0}
                max={16.0}
                step={0.1}
                onChange={(depth) => onUpdateRoom(selectedRoom.id, { depth })}
              />
            </div>

            {/* Floor finish */}
            <div>
              <span className="block text-xs font-medium text-[#475569] mb-2">
                Покрытие пола в 3D
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(FLOOR_MATERIAL_META) as FloorMaterial[]).map((fm) => {
                  const meta = FLOOR_MATERIAL_META[fm];
                  const active = selectedRoom.floorMaterial === fm;
                  return (
                    <button
                      key={fm}
                      type="button"
                      onClick={() =>
                        onUpdateRoom(selectedRoom.id, { floorMaterial: fm })
                      }
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                        active
                          ? 'border-[#2563EB] bg-[#EFF6FF]'
                          : 'border-[#E2E6EC] bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                        style={{ backgroundColor: meta.swatch }}
                      />
                      <span className="text-xs font-medium truncate">
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Add Opening inside room */}
            <div className="border-t border-[#E2E6EC] pt-4 space-y-2.5">
              <span className="block text-xs font-medium text-[#475569]">
                Добавить проём на стену
              </span>
              <select
                value={newOpeningWall}
                onChange={(e) => setNewOpeningWall(e.target.value as WallSide)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] bg-white text-xs font-medium text-[#18202C]"
              >
                {(Object.keys(WALL_SIDE_LABELS) as WallSide[]).map((w) => (
                  <option key={w} value={w}>
                    {WALL_SIDE_LABELS[w]}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onAddOpening(selectedRoom.id, newOpeningWall, 'door')
                  }
                  className="min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] hover:border-[#18202C] text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <DoorOpen className="w-4 h-4" />
                  <span>+ Дверь</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAddOpening(selectedRoom.id, newOpeningWall, 'window')
                  }
                  className="min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] hover:border-[#2563EB] text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <SquarePlus className="w-4 h-4" />
                  <span>+ Окно</span>
                </button>
              </div>
            </div>

            <div className="border-t border-[#E2E6EC] pt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onDuplicateRoom(selectedRoom.id)}
                className="min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] hover:bg-slate-50 text-xs font-semibold text-[#18202C] flex items-center justify-center gap-1.5"
              >
                <Copy className="w-4 h-4" />
                <span>Копия</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteRoom(selectedRoom.id)}
                className="min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50/60 hover:bg-red-100 text-xs font-semibold text-red-700 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Удалить</span>
              </button>
            </div>
          </>
        ) : selectedOpening ? (
          /* OPENING INSPECTOR */
          (() => {
            const hostRoom = project.rooms.find(
              (r) => r.id === selectedOpening.roomId
            );
            const wallLen = hostRoom
              ? getWallLength(hostRoom, selectedOpening.wall)
              : 4;
            return (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#64748B]">
                      {hostRoom?.name ?? 'Комната'}
                    </div>
                    <h2 className="text-base font-bold text-[#18202C]">
                      {selectedOpening.type === 'door' ? 'Дверь' : 'Окно'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelect(null)}
                    className="text-xs font-medium text-[#2563EB] hover:underline py-1 px-2"
                  >
                    Готово
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Стена расположения
                  </label>
                  <select
                    value={selectedOpening.wall}
                    onChange={(e) =>
                      onUpdateOpening(selectedOpening.id, {
                        wall: e.target.value as WallSide,
                      })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] bg-white text-sm font-medium"
                  >
                    {(Object.keys(WALL_SIDE_LABELS) as WallSide[]).map((w) => (
                      <option key={w} value={w}>
                        {WALL_SIDE_LABELS[w]}
                      </option>
                    ))}
                  </select>
                </div>

                <NumberStepper
                  label="Ширина проёма"
                  value={selectedOpening.width}
                  unit="м"
                  min={0.5}
                  max={Math.max(0.8, wallLen - 0.2)}
                  step={0.05}
                  onChange={(width) =>
                    onUpdateOpening(selectedOpening.id, { width })
                  }
                />

                <NumberStepper
                  label="Отступ от угла стены"
                  value={selectedOpening.offset}
                  unit="м"
                  min={0.1}
                  max={Math.max(0.1, wallLen - selectedOpening.width - 0.1)}
                  step={0.1}
                  onChange={(offset) =>
                    onUpdateOpening(selectedOpening.id, {
                      offset: clampOpeningOffset(
                        { offset, width: selectedOpening.width },
                        wallLen
                      ),
                    })
                  }
                />

                <NumberStepper
                  label="Высота проёма"
                  value={selectedOpening.height}
                  unit="м"
                  min={0.8}
                  max={project.ceilingHeight - 0.1}
                  step={0.05}
                  onChange={(height) =>
                    onUpdateOpening(selectedOpening.id, { height })
                  }
                />

                {selectedOpening.type === 'window' && (
                  <NumberStepper
                    label="Высота подоконника"
                    value={selectedOpening.sillHeight}
                    unit="м"
                    min={0.1}
                    max={1.4}
                    step={0.05}
                    onChange={(sillHeight) =>
                      onUpdateOpening(selectedOpening.id, { sillHeight })
                    }
                  />
                )}

                <button
                  type="button"
                  onClick={() => onDeleteOpening(selectedOpening.id)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50/60 hover:bg-red-100 text-xs font-semibold text-red-700 flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Удалить проём</span>
                </button>
              </>
            );
          })()
        ) : selectedFurniture ? (
          /* FURNITURE INSPECTOR */
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs text-[#64748B]">Предмет интерьера</div>
                <h2 className="text-base font-bold text-[#18202C]">
                  {selectedFurniture.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelect(null)}
                className="text-xs font-medium text-[#2563EB] hover:underline py-1 px-2"
              >
                Готово
              </button>
            </div>

            <NumberStepper
              label="Ширина"
              value={selectedFurniture.width}
              unit="м"
              min={0.3}
              max={4.5}
              step={0.05}
              onChange={(width) =>
                onUpdateFurniture(selectedFurniture.id, { width })
              }
            />
            <NumberStepper
              label="Глубина"
              value={selectedFurniture.depth}
              unit="м"
              min={0.3}
              max={3.5}
              step={0.05}
              onChange={(depth) =>
                onUpdateFurniture(selectedFurniture.id, { depth })
              }
            />

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateFurniture(selectedFurniture.id, {
                    rotation: ((selectedFurniture.rotation + 90) % 360) as
                      | 0
                      | 90
                      | 180
                      | 270,
                  })
                }
                className="min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] hover:bg-slate-50 text-xs font-semibold text-[#18202C] flex items-center justify-center gap-1.5"
              >
                <RotateCw className="w-4 h-4" />
                <span>Повернуть 90°</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteFurniture(selectedFurniture.id)}
                className="min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50/60 hover:bg-red-100 text-xs font-semibold text-red-700 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Удалить</span>
              </button>
            </div>
          </>
        ) : (
          /* APARTMENT SUMMARY & GLOBAL SETTINGS */
          <>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Название проекта
              </label>
              <input
                type="text"
                value={project.name}
                onChange={(e) => onUpdateProject({ name: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E6EC] text-sm font-semibold text-[#18202C] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 py-3 border-y border-[#E2E6EC]">
              <div>
                <div className="text-[11px] text-[#64748B]">Общая площадь</div>
                <div className="text-xl font-bold font-mono-tabular text-[#2563EB]">
                  {totalArea.toFixed(1)} м²
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Жилая площадь</div>
                <div className="text-xl font-bold font-mono-tabular text-[#18202C]">
                  {livingArea.toFixed(1)} м²
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <NumberStepper
                label="Высота потолков"
                value={project.ceilingHeight}
                unit="м"
                min={2.2}
                max={4.2}
                step={0.05}
                onChange={(ceilingHeight) =>
                  onUpdateProject({ ceilingHeight })
                }
              />
              <NumberStepper
                label="Толщина стен"
                value={project.wallThickness}
                unit="м"
                min={0.08}
                max={0.35}
                step={0.02}
                onChange={(wallThickness) =>
                  onUpdateProject({ wallThickness })
                }
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#475569] mb-2">
                Оттенок стен в 3D
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(WALL_COLOR_META) as WallColor[]).map((wc) => {
                  const meta = WALL_COLOR_META[wc];
                  const active = project.wallColor === wc;
                  return (
                    <button
                      key={wc}
                      type="button"
                      onClick={() => onUpdateProject({ wallColor: wc })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                        active
                          ? 'border-[#2563EB] bg-[#EFF6FF]'
                          : 'border-[#E2E6EC] bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: meta.swatch }}
                      />
                      <span className="text-xs font-medium truncate">
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Rooms List (tap to select on phone or desktop) */}
            <div className="border-t border-[#E2E6EC] pt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#475569]">
                  Помещения ({project.rooms.length})
                </span>
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  + Добавить
                </button>
              </div>
              <div className="divide-y divide-[#F1F4F8]">
                {project.rooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSelect({ kind: 'room', id: r.id })}
                    className="w-full min-h-[46px] py-2 px-2 -mx-2 rounded-lg hover:bg-[#F6F7F9] flex items-center justify-between text-left transition-colors"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-sm font-medium text-[#18202C] truncate">
                        {r.name}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#64748B]">
                        {r.width.toFixed(2)} × {r.depth.toFixed(2)} м
                      </div>
                    </div>
                    <span className="text-xs font-semibold font-mono-tabular text-[#18202C] shrink-0">
                      {getRoomArea(r).toFixed(1)} м²
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
