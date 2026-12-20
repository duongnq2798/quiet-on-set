// What each failure says, in plain words, and what the person can do next (spec §7).
import type { TakeErrorKind } from '../../shared/ipc';

export interface ErrorCopy { title: string; hint: string; action: 'retry' | 'sample' }

export const ERRORS: Record<TakeErrorKind, ErrorCopy> = {
  'no-key': { title: 'No API key', hint: 'Add PRESAGE_API_KEY to .env next to package.json, then restart. The sample take works without one.', action: 'sample' },
  auth: { title: 'The API key was rejected', hint: 'Check the key in .env against your Presage developer account.', action: 'sample' },
  credits: { title: 'SmartSpectra credits are used up', hint: 'The sample take still works.', action: 'sample' },
  network: { title: 'Could not reach Presage', hint: 'The SDK checks the key online before each take. Check the connection, then try again.', action: 'retry' },
  camera: { title: 'Camera unavailable', hint: 'Close other apps using it. In Windows Settings › Privacy & security › Camera, allow desktop apps.', action: 'retry' },
  'start-timeout': { title: 'The camera did not start within 30 s', hint: 'Sit so your face and chest are in view, then try again.', action: 'retry' },
  sdk: { title: 'The take stopped with an error', hint: 'SmartSpectra stopped reading. Check the camera view, then record again.', action: 'retry' },
};

/** SmartSpectra validation codes, as the hint the person can act on. */
export const VALIDATION_HINT: Record<number, string> = {
  1: 'No face found', 2: 'More than one face', 3: 'Center your face', 5: 'Too dark', 6: 'Too bright',
  7: 'Show more of your chest', 10: 'Camera adjusting', 11: 'Frame rate too low', 12: 'Too much movement',
  13: 'Move back a little', 14: 'Move closer', 15: 'Lower the camera or sit up', 16: 'Raise the camera', 17: 'Face the camera',
};

export const validationHint = (code: number): string | null => (code ? VALIDATION_HINT[code] ?? 'Adjust your framing' : null);

/** An error the screen is showing. discarded: a take was running and nothing of it was kept. */
export interface ErrorState { kind: TakeErrorKind; detail: string | null; discarded: boolean }
