import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'full') {
      return (
        <div className="p-3.5 rounded-xl bg-[#F6F7F9] border border-[#E2E6EC] text-xs text-[#475569] flex items-center gap-2.5">
          <Smartphone className="w-4 h-4 text-[#2563EB] shrink-0" />
          <span>Приложение уже установлено на устройство и работает офлайн.</span>
        </div>
      );
    }
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'full'
            ? 'w-full min-h-[46px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[38px] px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Установить</span>
      </button>
    );
  }

  // On iOS Safari or browsers without native prompt yet (in full settings modal)
  if (isIOS || variant === 'full') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            variant === 'full'
              ? 'w-full min-h-[46px] px-4 rounded-xl border border-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0'
              : 'min-h-[38px] px-3 rounded-xl border border-[#E2E6EC] bg-white hover:bg-slate-50 text-[#18202C] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Smartphone className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          <span>{variant === 'full' ? 'Установить на телефон' : 'На экран'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E6EC] p-5 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-[#18202C]">
                  Установка на телефон
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#64748B] hover:bg-slate-100"
                  aria-label="Закрыть инструкцию"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2.5 text-sm text-[#475569]">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Нажмите кнопку{' '}
                      <strong className="text-[#18202C] inline-flex items-center gap-1">
                        Поделиться <Share className="w-3.5 h-3.5 inline" />
                      </strong>{' '}
                      в нижней панели Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Прокрутите список вниз и выберите{' '}
                      <strong className="text-[#18202C]">«На экран Домой»</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Нажмите <strong className="text-[#18202C]">«Добавить»</strong> — приложение появится как иконка и сможет работать без интернета.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 text-sm text-[#475569]">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Откройте меню браузера (три точки в правом верхнем углу Chrome / Edge).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Выберите <strong className="text-[#18202C]">«Установить приложение»</strong> или{' '}
                      <strong className="text-[#18202C]">«Добавить на гл. экран»</strong>.
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#18202C] hover:bg-[#273244] text-white text-xs font-semibold transition-colors"
              >
                Понятно
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-14 md:top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-[#18202C] text-white text-xs font-medium shadow-lg flex items-center gap-2 whitespace-nowrap">
      <WifiOff className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
      <span>Автономный режим — приложение работает без интернета</span>
    </div>
  );
};
