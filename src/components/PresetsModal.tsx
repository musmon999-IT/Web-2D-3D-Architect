import React from 'react';
import { Check, Download, FileCode2, FileJson, X } from 'lucide-react';
import { APARTMENT_PRESETS } from '../data/presets';
import { ApartmentProject } from '../types/apartment';
import { getTotalArea } from '../utils/geometry';
import { PWAInstallButton } from './PWAInstallButton';

interface PresetsModalProps {
  open: boolean;
  currentProject: ApartmentProject;
  onClose: () => void;
  onSelectPreset: (project: ApartmentProject) => void;
  onExportSvg: () => void;
  onExportJson: () => void;
  onImportJson: (project: ApartmentProject) => void;
}

export const PresetsModal: React.FC<PresetsModalProps> = ({
  open,
  currentProject,
  onClose,
  onSelectPreset,
  onExportSvg,
  onExportJson,
  onImportJson,
}) => {
  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ApartmentProject;
        if (parsed && Array.isArray(parsed.rooms)) {
          onImportJson(parsed);
          onClose();
        }
      } catch {
        // Ignore invalid JSON files gracefully
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E6EC] shadow-xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E6EC]">
          <div>
            <h2 className="text-lg font-bold text-[#18202C]">
              Типовые планировки и экспорт
            </h2>
            <p className="text-xs text-[#64748B]">
              Готовые шаблоны для клиентов, сотрудников и учебных расчётов
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#64748B] hover:bg-slate-100 hover:text-[#18202C]"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Presets */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#475569]">
              Выберите шаблон квартиры
            </h3>
            <div className="space-y-2">
              {APARTMENT_PRESETS.map((preset) => {
                const area = getTotalArea(preset.project.rooms);
                const isCurrent = currentProject.id === preset.project.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(preset.project);
                      onClose();
                    }}
                    className={`w-full p-3.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                      isCurrent
                        ? 'border-[#2563EB] bg-[#EFF6FF]'
                        : 'border-[#E2E6EC] bg-white hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#18202C]">
                          {preset.title}
                        </span>
                        {isCurrent && (
                          <Check className="w-4 h-4 text-[#2563EB] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {preset.subtitle}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono-tabular text-[#18202C]">
                        {area.toFixed(1)} м²
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {preset.project.rooms.length} комн.
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Export / Import */}
          <div className="border-t border-[#E2E6EC] pt-5 space-y-3">
            <h3 className="text-xs font-semibold text-[#475569]">
              Экспорт и передача проекта
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportSvg}
                className="min-h-[46px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <FileCode2 className="w-4 h-4" />
                <span>Скачать 2D чертёж (SVG)</span>
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="min-h-[46px] px-4 rounded-xl border border-[#E2E6EC] hover:bg-slate-50 text-[#18202C] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <FileJson className="w-4 h-4" />
                <span>Сохранить файл проекта (.json)</span>
              </button>
            </div>

            <label className="min-h-[46px] px-4 rounded-xl border border-dashed border-[#CBD5E1] hover:border-[#2563EB] text-[#475569] hover:text-[#2563EB] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <Download className="w-4 h-4 rotate-180" />
              <span>Загрузить проект из файла (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
          </div>

          {/* Install on Phone / Offline App */}
          <div className="border-t border-[#E2E6EC] pt-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#475569]">
              Приложение на телефон (без интернета)
            </h3>
            <PWAInstallButton variant="full" />
          </div>
        </div>
      </div>
    </div>
  );
};
