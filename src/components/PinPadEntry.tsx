import React, { useEffect, useRef } from 'react';
import { Lock, Delete } from 'lucide-react';
import { PIN_CODE_LENGTH } from '../utils/pinPadLogic';

interface PinPadEntryProps {
  pin: string;
  hasError: boolean;
  errorMessage: string;
  title?: string;
  subtitle?: React.ReactNode;
  hintTestId?: string;
  errorTestId?: string;
  testIdPrefix: string;
  submitLabel?: string;
  submitTestId?: string;
  enableKeyboardCapture?: boolean;
  onDigitPress: (digit: string) => void;
  onBackspace: () => void;
  onSubmit: () => void;
  footerAction?: React.ReactNode;
}

export const PinPadEntry: React.FC<PinPadEntryProps> = ({
  pin,
  hasError,
  errorMessage,
  title = 'Введите 4-значный пароль',
  subtitle = 'Нажмите цифры ниже или наберите на клавиатуре',
  hintTestId,
  errorTestId,
  testIdPrefix,
  submitLabel = 'Войти',
  submitTestId,
  enableKeyboardCapture = true,
  onDigitPress,
  onBackspace,
  onSubmit,
  footerAction,
}) => {
  const onDigitRef = useRef(onDigitPress);
  const onBackspaceRef = useRef(onBackspace);
  const onSubmitRef = useRef(onSubmit);
  onDigitRef.current = onDigitPress;
  onBackspaceRef.current = onBackspace;
  onSubmitRef.current = onSubmit;

  // Support physical hardware keyboards without rendering a focusable <input> that opens mobile soft keyboards
  useEffect(() => {
    if (!enableKeyboardCapture || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        onDigitRef.current(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        onBackspaceRef.current();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onSubmitRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enableKeyboardCapture]);

  return (
    <div className="space-y-4">
      <div className="text-center space-y-2.5">
        <div className="w-12 h-12 rounded-2xl bg-[#FFF5F9] border border-dashed border-[#F7BFD5] flex items-center justify-center mx-auto text-[#C86D8E]">
          <Lock className="w-5 h-5" />
        </div>

        <div className="space-y-1">
          <p className="block text-sm font-extrabold text-[#3F3947]">{title}</p>
          <p
            data-testid={hintTestId}
            className="text-xs text-[#6E677A] leading-relaxed"
          >
            {subtitle}
          </p>
        </div>

        {/* Non-focusable visual 4-slot PIN dots so tapping never triggers mobile virtual keyboards */}
        <div
          role="group"
          aria-label={`Введено ${pin.length} из ${PIN_CODE_LENGTH} цифр`}
          data-testid={`${testIdPrefix}-dots`}
          data-pin-length={pin.length}
          className="flex items-center justify-center gap-2.5 pt-1 select-none"
        >
          {Array.from({ length: PIN_CODE_LENGTH }).map((_, slotIdx) => {
            const filled = slotIdx < pin.length;
            return (
              <div
                key={slotIdx}
                aria-hidden="true"
                className={`w-12 h-12 rounded-2xl border-[1.5px] border-dashed flex items-center justify-center transition-all duration-150 ${
                  hasError
                    ? 'border-[#E0578B] bg-[#FFF2F6]'
                    : filled
                      ? 'border-[#3B97E3] bg-[#EBF6FF]'
                      : 'border-[#CBE6FA] bg-[#F9FCFF]'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full transition-transform duration-150 ${
                    filled
                      ? 'bg-[#3B7EA8] scale-100'
                      : hasError
                        ? 'bg-[#F2B5CB] scale-75'
                        : 'bg-[#D5E6F5] scale-75'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {hasError && (
          <p
            role="alert"
            data-testid={errorTestId}
            className="text-xs font-bold text-[#C83E6B] bg-[#FFF2F6] py-2 px-3 rounded-xl border border-[#F7BFD5] max-w-xs mx-auto"
          >
            {errorMessage}
          </p>
        )}
      </div>

      {/* Comfortable 48px Touch Keypad */}
      <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto select-none">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            data-testid={`${testIdPrefix}-digit-${digit}`}
            onClick={() => onDigitPress(digit)}
            className="min-h-[48px] rounded-2xl font-mono tabular-nums text-lg font-bold text-[#3F3947] bg-[#F6FBFF] border border-[#D4ECFC] hover:bg-[#E7F4FE] active:scale-[0.97] transition-all cursor-pointer touch-manipulation"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          data-testid={`${testIdPrefix}-backspace-btn`}
          onClick={onBackspace}
          aria-label="Стереть последнюю цифру"
          className="min-h-[48px] rounded-2xl text-xs font-bold text-[#736B80] bg-[#FFF5F9] border border-[#FAD2E1] hover:bg-[#FCE9F1] active:scale-[0.97] flex items-center justify-center transition-all cursor-pointer touch-manipulation"
        >
          <Delete className="w-5 h-5 text-[#C86D8E]" />
        </button>
        <button
          type="button"
          data-testid={`${testIdPrefix}-digit-0`}
          onClick={() => onDigitPress('0')}
          className="min-h-[48px] rounded-2xl font-mono tabular-nums text-lg font-bold text-[#3F3947] bg-[#F6FBFF] border border-[#D4ECFC] hover:bg-[#E7F4FE] active:scale-[0.97] transition-all cursor-pointer touch-manipulation"
        >
          0
        </button>
        <button
          type="button"
          data-testid={submitTestId || `${testIdPrefix}-submit-btn`}
          onClick={onSubmit}
          className="min-h-[48px] rounded-2xl text-sm font-extrabold text-white bg-gradient-to-r from-[#E6739F] to-[#4A9FE5] hover:brightness-105 active:scale-[0.97] transition-all cursor-pointer touch-manipulation"
        >
          {submitLabel}
        </button>
      </div>

      {footerAction}
    </div>
  );
};
