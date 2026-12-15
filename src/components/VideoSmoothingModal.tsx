import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Film, RefreshCw, Upload, X, AlertCircle } from 'lucide-react';
import { formatGuestSignature, type BabyQuestionnaire } from '../utils/revealLogic';
import { lockBodyScroll } from '../utils/scrollLock';
import { base64DataUrlToBlob } from '../utils/videoOptimization';
import {
  downloadSingleVideoFile,
  rebuildSmoothFiveSecondVideo,
  type SmoothedVideoResult,
} from '../utils/videoSmoother';

export interface ManualUploadedVideoCandidate {
  blobUrl: string;
  dataUrl: string;
  mimeType: string;
  durationSec: number;
}

interface VideoSmoothingModalProps {
  questionnaire: BabyQuestionnaire;
  initialManualCandidate?: ManualUploadedVideoCandidate | null;
  onSaveVideoOnly: (questionnaireId: string, newVideoDataUrl: string) => Promise<void> | void;
  onClose: () => void;
}

const GPU_CIRCLE_STYLE: React.CSSProperties = {
  transform: 'translateZ(0)',
  willChange: 'transform',
};

export const VideoSmoothingModal: React.FC<VideoSmoothingModalProps> = ({
  questionnaire,
  initialManualCandidate = null,
  onSaveVideoOnly,
  onClose,
}) => {
  const [phase, setPhase] = useState<'processing' | 'compare' | 'error'>(() =>
    initialManualCandidate
      ? 'compare'
      : questionnaire.voiceWishDataUrl
        ? 'processing'
        : 'error'
  );
  const [progressPercent, setProgressPercent] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [targetDurationSec, setTargetDurationSec] = useState(5);
  const [stallRecoveries, setStallRecoveries] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(() =>
    !initialManualCandidate && !questionnaire.voiceWishDataUrl
      ? 'У этой анкеты пока нет видео. Загрузите ролик вручную ниже.'
      : null
  );
  const [isSaving, setIsSaving] = useState(false);

  const [smoothedResult, setSmoothedResult] = useState<{
    blobUrl: string;
    dataUrl: string;
    mimeType: string;
    durationSec: number;
    frameCount?: number;
    stallRecoveries?: number;
    isManual?: boolean;
  } | null>(() =>
    initialManualCandidate
      ? {
          blobUrl: initialManualCandidate.blobUrl,
          dataUrl: initialManualCandidate.dataUrl,
          mimeType: initialManualCandidate.mimeType,
          durationSec: initialManualCandidate.durationSec,
          isManual: true,
        }
      : null
  );

  const [originalPlayableSrc, setOriginalPlayableSrc] = useState<string | undefined>(undefined);
  const manualFileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeSmoothedBlobRef = useRef<string | null>(initialManualCandidate?.blobUrl || null);

  // Convert original DataURL to Blob ObjectURL so "Было" plays smoothly without huge strings in DOM
  useEffect(() => {
    const raw = questionnaire.voiceWishDataUrl;
    if (!raw) {
      setOriginalPlayableSrc(undefined);
      return;
    }
    if (!raw.startsWith('data:')) {
      setOriginalPlayableSrc(raw);
      return;
    }
    const blob = base64DataUrlToBlob(raw);
    if (!blob) {
      setOriginalPlayableSrc(raw);
      return;
    }
    const objUrl = URL.createObjectURL(blob);
    setOriginalPlayableSrc(objUrl);
    return () => {
      try {
        URL.revokeObjectURL(objUrl);
      } catch {
        // ignore
      }
    };
  }, [questionnaire.voiceWishDataUrl]);

  // Revoke any generated "Стало" ObjectURL on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (activeSmoothedBlobRef.current) {
        try {
          URL.revokeObjectURL(activeSmoothedBlobRef.current);
        } catch {
          // ignore
        }
        activeSmoothedBlobRef.current = null;
      }
    };
  }, []);

  // Lock body scroll & Escape key
  useEffect(() => {
    const unlockScroll = lockBodyScroll();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unlockScroll();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSaving, onClose]);

  const startRebuildPipeline = async () => {
    const src = questionnaire.voiceWishDataUrl;
    if (!src) {
      setErrorMsg('У этой анкеты пока нет исходного видео. Вы можете загрузить его вручную.');
      setPhase('error');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (activeSmoothedBlobRef.current) {
      try {
        URL.revokeObjectURL(activeSmoothedBlobRef.current);
      } catch {
        // ignore
      }
      activeSmoothedBlobRef.current = null;
    }

    setPhase('processing');
    setProgressPercent(0);
    setElapsedSec(0);
    setTargetDurationSec(5);
    setStallRecoveries(0);
    setErrorMsg(null);
    setSmoothedResult(null);

    try {
      const rebuilt: SmoothedVideoResult = await rebuildSmoothFiveSecondVideo({
        sourceVideoUrl: src,
        signal: controller.signal,
        onProgress: (info) => {
          setProgressPercent(info.percent);
          setElapsedSec(info.elapsedSec);
          setTargetDurationSec(info.durationSec);
          setStallRecoveries(info.stallRecoveries);
        },
      });
      if (controller.signal.aborted) {
        try {
          URL.revokeObjectURL(rebuilt.blobUrl);
        } catch {
          // ignore
        }
        return;
      }
      activeSmoothedBlobRef.current = rebuilt.blobUrl;
      setSmoothedResult({
        blobUrl: rebuilt.blobUrl,
        dataUrl: rebuilt.dataUrl,
        mimeType: rebuilt.mimeType,
        durationSec: rebuilt.durationSec,
        frameCount: rebuilt.frameCount,
        stallRecoveries: rebuilt.stallRecoveries,
        isManual: false,
      });
      setPhase('compare');
    } catch (err) {
      if (controller.signal.aborted) return;
      setErrorMsg(
        err instanceof Error && err.message && err.message !== 'Aborted'
          ? err.message
          : 'Не удалось пересобрать видео в браузере. Попробуйте повторить или загрузить вручную.'
      );
      setPhase('error');
    }
  };

  useEffect(() => {
    if (!initialManualCandidate && questionnaire.voiceWishDataUrl) {
      void startRebuildPipeline();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleManualFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
            resolve(reader.result);
          } else {
            reject(new Error('Не удалось прочитать выбранный файл.'));
          }
        };
        reader.onerror = () => reject(new Error('Ошибка чтения видеофайла.'));
        reader.readAsDataURL(file);
      });

      const nextBlobUrl = URL.createObjectURL(file);
      if (activeSmoothedBlobRef.current) {
        try {
          URL.revokeObjectURL(activeSmoothedBlobRef.current);
        } catch {
          // ignore
        }
      }
      activeSmoothedBlobRef.current = nextBlobUrl;

      setSmoothedResult({
        blobUrl: nextBlobUrl,
        dataUrl,
        mimeType: file.type || 'video/mp4',
        durationSec: 5,
        isManual: true,
      });
      setErrorMsg(null);
      setPhase('compare');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Не удалось загрузить выбранное видео.'
      );
      setPhase('error');
    }
  };

  const handleSaveReplace = async () => {
    if (!smoothedResult?.dataUrl || isSaving) return;
    setIsSaving(true);
    try {
      await onSaveVideoOnly(questionnaire.id, smoothedResult.dataUrl);
      onClose();
    } catch {
      setErrorMsg('Не удалось сохранить новое видео. Попробуйте ещё раз.');
      setIsSaving(false);
    }
  };

  const handleDownloadAction = () => {
    const targetUrl = smoothedResult?.blobUrl || originalPlayableSrc || questionnaire.voiceWishDataUrl;
    if (!targetUrl) return;
    const suffix = smoothedResult ? 'smooth_30fps' : 'original';
    void downloadSingleVideoFile(
      targetUrl,
      `${questionnaire.parentName}_${questionnaire.id}_${suffix}`
    );
  };

  if (typeof document === 'undefined') return null;

  const guestTitle = formatGuestSignature(questionnaire.parentName, questionnaire.relation);
  const isBoy = questionnaire.gender === 'boy';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-smoothing-modal-title"
      data-testid="video-smoothing-modal"
      onClick={() => {
        if (!isSaving) onClose();
      }}
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-[#3F3947]/50 overflow-y-auto modal-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative my-auto w-full max-w-[660px] ${
          isBoy ? 'cloud-card-blue' : 'cloud-card-pink'
        } p-1.5 modal-card-enter`}
      >
        <div
          className={`relative ${
            isBoy ? 'cloud-stitch-blue' : 'cloud-stitch-pink'
          } bg-white p-4 sm:p-6 space-y-4 text-center`}
        >
          <button
            type="button"
            data-testid="smooth-modal-close-btn"
            aria-label="Закрыть окно исправления плавности"
            disabled={isSaving}
            onClick={onClose}
            className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-white hover:bg-[#FFF0F6] text-[#5A5365] hover:text-[#C86D8E] border border-dashed border-[#D4ECFC] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="pr-8 pl-8 space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF7FF] border border-dashed border-[#7CC6F2] text-[11px] font-extrabold text-[#1E6091]">
              <Film className="w-3.5 h-3.5 shrink-0 text-[#D81B60]" />
              <span>Исправить плавность видео · 480×480 · 30 FPS</span>
            </div>
            <h2
              id="video-smoothing-modal-title"
              className="font-display text-lg sm:text-xl font-extrabold text-[#3F3947]"
            >
              {guestTitle}
            </h2>
            <p className="text-xs text-[#6E6878] font-medium">
              Имя, ответы и пожелание в анкете останутся без изменений — обновится только видео-кружок.
            </p>
          </div>

          <input
            ref={manualFileInputRef}
            type="file"
            accept="video/*"
            data-testid="smooth-manual-upload-input"
            onChange={handleManualFileSelect}
            className="sr-only"
          />

          {phase === 'processing' && (
            <div
              data-testid="smooth-processing-state"
              className="rounded-2xl bg-[#F7FBFF] border-[1.5px] border-dashed border-[#A8D8F8] p-5 space-y-3"
            >
              <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-[#1E6091]">
                <span className="w-4 h-4 rounded-full border-2 border-[#2E86DE] border-t-transparent animate-spin" />
                <span>Пересобираем 5-секундный ролик в ровные 30 FPS...</span>
              </div>

              <div className="w-full h-3 rounded-full bg-white border border-[#CBE6FA] overflow-hidden p-0.5">
                <div
                  data-testid="smooth-progress-bar"
                  style={{ width: `${Math.max(4, progressPercent)}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-[#5CAEE6] to-[#F497B6] transition-[width] duration-150"
                />
              </div>

              <div className="flex items-center justify-between text-xs font-bold text-[#5A5365]">
                <span>
                  {elapsedSec.toFixed(1)} / {targetDurationSec.toFixed(1)} сек
                </span>
                <span>
                  {progressPercent}%{stallRecoveries > 0 ? ` · пропущено зависаний: ${stallRecoveries}` : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="smooth-cancel-btn"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-[#6E6878] bg-white border border-dashed border-[#CBE6FA] hover:bg-[#FFF5F9] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}

          {phase === 'error' && (
            <div
              data-testid="smooth-error-state"
              className="rounded-2xl bg-[#FFF5F8] border-[1.5px] border-dashed border-[#F497B6] p-4 space-y-3"
            >
              <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-extrabold text-[#B83B66]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg || 'Не удалось пересобрать видео.'}</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {questionnaire.voiceWishDataUrl && (
                  <button
                    type="button"
                    onClick={() => void startRebuildPipeline()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-[#1E6091] bg-white border border-dashed border-[#7CC6F2] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Попробовать ещё раз</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="smooth-manual-upload-btn"
                  onClick={() => manualFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-[#AD3967] bg-white border border-dashed border-[#F497B6] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Загрузить вручную</span>
                </button>
                {questionnaire.voiceWishDataUrl && (
                  <button
                    type="button"
                    data-testid="smooth-download-btn"
                    onClick={handleDownloadAction}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-[#1E6091] bg-[#EBF7FF] border border-dashed border-[#7CC6F2] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Скачать</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="smooth-cancel-btn"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-[#6E6878] bg-white border border-dashed border-[#D4ECFC] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}

          {phase === 'compare' && smoothedResult && (
            <div data-testid="smooth-compare-view" className="space-y-4">
              {/* Two Circular Side-by-Side Comparison Players: Было и Стало */}
              <div className="grid grid-cols-2 gap-3 sm:gap-5 items-start">
                <div className="flex flex-col items-center space-y-2 p-2.5 sm:p-3 rounded-2xl bg-[#F9FCFF] border border-dashed border-[#CBE6FA]">
                  <span className="px-3 py-0.5 rounded-full text-xs font-extrabold text-[#5A5365] bg-white border border-[#D4ECFC]">
                    Было
                  </span>
                  <div
                    style={GPU_CIRCLE_STYLE}
                    className="w-32 h-32 xs:w-36 xs:h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden border-[3px] border-white bg-[#EBF7FF]"
                  >
                    {originalPlayableSrc ? (
                      <video
                        data-testid="smooth-before-video"
                        src={originalPlayableSrc}
                        autoPlay
                        loop
                        muted
                        playsInline
                        disablePictureInPicture
                        preload="auto"
                        style={GPU_CIRCLE_STYLE}
                        className="w-full h-full rounded-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-[#857F92] px-2">
                        Нет видео
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-[#787185]">
                    Исходный файл
                  </span>
                </div>

                <div className="flex flex-col items-center space-y-2 p-2.5 sm:p-3 rounded-2xl bg-[#FFF9FC] border border-dashed border-[#F497B6]">
                  <span className="px-3 py-0.5 rounded-full text-xs font-extrabold text-[#AD3967] bg-white border border-[#FAD2E1]">
                    Стало
                  </span>
                  <div
                    style={GPU_CIRCLE_STYLE}
                    className="w-32 h-32 xs:w-36 xs:h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden border-[3px] border-white bg-[#FFF0F6]"
                  >
                    <video
                      data-testid="smooth-after-video"
                      src={smoothedResult.blobUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      disablePictureInPicture
                      preload="auto"
                      style={GPU_CIRCLE_STYLE}
                      className="w-full h-full rounded-full object-cover object-center"
                    />
                  </div>
                  <span className="text-[10px] font-bold text-[#3B7EA8]">
                    {smoothedResult.isManual
                      ? 'Загружен вручную'
                      : `${smoothedResult.durationSec.toFixed(1)} сек · 30 FPS · 480×480`}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <p role="alert" className="text-xs font-bold text-[#D81B60]">
                  {errorMsg}
                </p>
              )}

              {/* Primary Safe Save / Cancel Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="smooth-save-replace-btn"
                  disabled={isSaving}
                  onClick={() => void handleSaveReplace()}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-[#2E86DE] via-[#8E3A75] to-[#D81B60] hover:opacity-95 cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{isSaving ? 'Сохраняем...' : 'Сохранить вместо старого'}</span>
                </button>

                <button
                  type="button"
                  data-testid="smooth-cancel-btn"
                  disabled={isSaving}
                  onClick={onClose}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold text-[#5A5365] bg-white border border-dashed border-[#CBE6FA] hover:bg-[#F2F9FE] cursor-pointer disabled:opacity-60"
                >
                  <span>Отмена</span>
                </button>
              </div>

              {/* Extra Manual Tools: Скачать и Загрузить вручную + Пересобрать снова */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 border-t border-dashed border-[#E2EEF9]">
                <button
                  type="button"
                  data-testid="smooth-download-btn"
                  disabled={isSaving}
                  onClick={handleDownloadAction}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold text-[#1E6091] bg-[#F2F9FE] border border-dashed border-[#7CC6F2] hover:bg-[#E1F3FF] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Скачать</span>
                </button>

                <button
                  type="button"
                  data-testid="smooth-manual-upload-btn"
                  disabled={isSaving}
                  onClick={() => manualFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold text-[#AD3967] bg-[#FFF5F9] border border-dashed border-[#F497B6] hover:bg-[#FCE4EE] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Загрузить вручную</span>
                </button>

                {questionnaire.voiceWishDataUrl && (
                  <button
                    type="button"
                    data-testid="smooth-rebuild-again-btn"
                    disabled={isSaving}
                    onClick={() => void startRebuildPipeline()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#6E6878] bg-white border border-dashed border-[#D4ECFC] hover:bg-[#F8FCFF] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Пересобрать заново</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
