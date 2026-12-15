export interface PinEntryState {
  pin: string;
  hasError: boolean;
}

export interface PinStepResult {
  state: PinEntryState;
  unlocked: boolean;
}

export const PIN_CODE_LENGTH = 4;

/**
 * Pure state machine step for entering one digit on a 4-digit touch/keyboard PIN pad.
 * - Clears any previous error as soon as a new digit is entered.
 * - Automatically validates once 4 digits are reached.
 * - On incorrect 4-digit entry, clears the PIN immediately so the user never has to delete manually.
 */
export function applyPinDigit(
  current: PinEntryState,
  digit: string,
  verifyFn: (candidatePin: string) => boolean,
  pinLength = PIN_CODE_LENGTH
): PinStepResult {
  const cleanDigit = digit.replace(/\D/g, '').slice(0, 1);
  if (!cleanDigit) {
    return { state: current, unlocked: false };
  }

  const basePin = current.hasError ? '' : current.pin.replace(/\D/g, '').slice(0, pinLength);
  if (basePin.length >= pinLength) {
    return { state: { pin: basePin, hasError: false }, unlocked: false };
  }

  const nextPin = basePin + cleanDigit;
  if (nextPin.length === pinLength) {
    if (verifyFn(nextPin)) {
      return {
        state: { pin: '', hasError: false },
        unlocked: true,
      };
    }
    return {
      state: { pin: '', hasError: true },
      unlocked: false,
    };
  }

  return {
    state: { pin: nextPin, hasError: false },
    unlocked: false,
  };
}

/**
 * Removes the last entered digit and clears any active error indicator.
 */
export function applyPinBackspace(current: PinEntryState): PinEntryState {
  return {
    pin: current.pin.slice(0, -1),
    hasError: false,
  };
}

/**
 * Explicitly validates the current PIN (e.g. pressing "Войти" or Enter).
 * Clears the PIN and flags an error when invalid so the user can immediately re-enter.
 */
export function submitPinCandidate(
  current: PinEntryState,
  verifyFn: (candidatePin: string) => boolean
): PinStepResult {
  const cleanPin = current.pin.replace(/\D/g, '');
  if (cleanPin.length > 0 && verifyFn(cleanPin)) {
    return {
      state: { pin: '', hasError: false },
      unlocked: true,
    };
  }
  return {
    state: { pin: '', hasError: true },
    unlocked: false,
  };
}
