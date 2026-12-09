/* ─── Volodka RPG – Save storage (localStorage access layer) ─── */
/* Two-phase write with rollback, plus load-time recovery: when the primary
 * is missing or fails parsing/validation we fall back to the backup key so
 * a damaged primary save doesn't wipe the player's progress. Corrupt keys are never
 * removed here — they stay readable for manual recovery until the next
 * successful save overwrites them. */

import { subscribeGameSaved } from '../storeEffects';
import {
  validateSaveData,
  type SavePayload,
} from '@/shared/validation/saveSchema';
import {
  clearAllPersistedGameData as clearPersistedGameData,
  removePersistedKeys as removePersistedStorageKeys,
  SAVE_BACKUP_KEY,
  SAVE_KEY,
  type PersistedStorage,
} from '@/shared/persistence/persistedStorageOps';
import { migrateSaveData } from './saveMigrations';
import {
  isQuotaExceededError,
  warnIfStorageNearLimit,
} from '@/shared/persistence/quotaCheck';

export {
  SAVE_KEY,
  SAVE_BACKUP_KEY,
  SAVE_SLOT_COUNT,
  type PersistedStorage,
} from '@/shared/persistence/persistedStorageOps';

const savePresenceListeners = new Set<() => void>();
let savePresenceHooksInstalled = false;
let unsubGameSaved: (() => void) | undefined;

/** Whether a primary or recoverable backup save exists for the menu continue button. */
export function getSavePresence(): boolean {
  try {
    return (
      localStorage.getItem(SAVE_KEY) !== null ||
      localStorage.getItem(SAVE_BACKUP_KEY) !== null
    );
  } catch {
    // Storage can be blocked by browser privacy/security settings. The menu
    // must remain usable; an attempted save will report the storage failure.
    return false;
  }
}

/** Notify React subscribers that primary or backup save presence may have changed. */
export function notifySavePresenceChange(): void {
  for (const listener of savePresenceListeners) listener();
}

function onSaveStorageEvent(e: StorageEvent): void {
  if (e.key === SAVE_KEY || e.key === SAVE_BACKUP_KEY || e.key === null) {
    notifySavePresenceChange();
  }
}

function installSavePresenceHooks(): void {
  if (savePresenceHooksInstalled) return;
  savePresenceHooksInstalled = true;
  window.addEventListener('storage', onSaveStorageEvent);
  unsubGameSaved = subscribeGameSaved(notifySavePresenceChange);
}

function uninstallSavePresenceHooks(): void {
  if (savePresenceListeners.size > 0) return;
  savePresenceHooksInstalled = false;
  window.removeEventListener('storage', onSaveStorageEvent);
  unsubGameSaved?.();
  unsubGameSaved = undefined;
}

/** useSyncExternalStore subscribe — storage events + game:saved in this tab. */
export function subscribeSavePresence(onStoreChange: () => void): () => void {
  savePresenceListeners.add(onStoreChange);
  installSavePresenceHooks();
  return () => {
    savePresenceListeners.delete(onStoreChange);
    uninstallSavePresenceHooks();
  };
}

/** Two-phase save: backup current → write → validate → rollback on failure.
 *
 *  Аудит 5.1/I5.1: модуль quotaCheck долго лежал мёртвым грузом. Теперь
 *  перед записью проверяется заполненность (русский toast при ≥80 %), а
 *  QuotaExceeded при записи классифицируется и логируется по-русски вместо
 *  тихого/неясного отказа. */
export function writeSaveToLocalStorage(json: string): boolean {
  warnIfStorageNearLimit();

  const current = localStorage.getItem(SAVE_KEY);
  // Only promote the current save to backup when it is itself valid —
  // otherwise a corrupt primary would destroy the last good backup.
  if (current && validateSaveData(current).success) {
    try {
      localStorage.setItem(SAVE_BACKUP_KEY, current);
    } catch (err) {
      // Переполнение на бэкапе не должно ронять основную запись —
      // продолжаем без свежего бэкапа (старый остаётся на месте).
      if (!isQuotaExceededError(err)) throw err;
      console.error(
        '[saveGame] Хранилище переполнено — резервная копия не обновлена.',
        err,
      );
    }
  }

  try {
    localStorage.setItem(SAVE_KEY, json);
  } catch (err) {
    if (isQuotaExceededError(err)) {
      console.error(
        '[saveGame] Запись сохранения не удалась: хранилище браузера переполнено (QuotaExceeded). Удалите старые сохранения или очистите хранилище.',
        err,
      );
      return false;
    }
    throw err;
  }

  const verification = validateSaveData(localStorage.getItem(SAVE_KEY) ?? '');
  if (!verification.success) {
    console.error('[saveGame] Post-write validation failed:', verification.error);
    if (current) {
      localStorage.setItem(SAVE_KEY, current);
    } else {
      localStorage.removeItem(SAVE_KEY);
    }
    return false;
  }

  notifySavePresenceChange();
  return true;
}

/* ─── Load-time resolution with backup fallback ─── */

export type ResolvedSave =
  | { status: 'empty' }
  | { status: 'ok'; data: SavePayload }
  | { status: 'recovered-from-backup'; data: SavePayload; primaryError: string }
  | { status: 'corrupt'; primaryError: string; backupError: string };

/**
 * Parse and migrate both current and legacy save payloads before schema validation.
 */
function validateStoredSave(raw: string) {
  let parsed: unknown;
  try {
    parsed = migrateSaveData(JSON.parse(raw));
  } catch {
    parsed = null;
  }

  return validateSaveData(
    parsed !== null ? JSON.stringify(parsed) : raw,
  );
}

/**
 * Reads the primary save, falling back to backup when the primary is missing
 * or invalid. Never deletes either key: raw data remains available for manual
 * recovery even when both copies fail validation.
 */
export function resolveSaveFromStorage(): ResolvedSave {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw === null) {
    const backupRaw = localStorage.getItem(SAVE_BACKUP_KEY);
    if (backupRaw === null) return { status: 'empty' };

    const backup = validateStoredSave(backupRaw);
    if (backup.success) {
      return {
        status: 'recovered-from-backup',
        data: backup.data,
        primaryError: 'Основное сохранение отсутствует.',
      };
    }

    return {
      status: 'corrupt',
      primaryError: 'Основное сохранение отсутствует.',
      backupError: backup.error,
    };
  }

  const primary = validateStoredSave(raw);
  if (primary.success) {
    return { status: 'ok', data: primary.data };
  }

  const backupRaw = localStorage.getItem(SAVE_BACKUP_KEY);
  if (backupRaw !== null) {
    const backup = validateStoredSave(backupRaw);
    if (backup.success) {
      return {
        status: 'recovered-from-backup',
        data: backup.data,
        primaryError: primary.error,
      };
    }
    return {
      status: 'corrupt',
      primaryError: primary.error,
      backupError: backup.error,
    };
  }

  return {
    status: 'corrupt',
    primaryError: primary.error,
    backupError: 'Резервная копия отсутствует.',
  };
}

/** Remove primary save, backup, and manual save slots. */
export function clearAllPersistedGameData(
  storage: PersistedStorage | null = typeof localStorage !== 'undefined' ? localStorage : null,
): void {
  clearPersistedGameData(storage);
  notifySavePresenceChange();
}

/** Remove arbitrary persisted keys (settings, accessibility, etc.). */
export function removePersistedKeys(
  storage: PersistedStorage | null,
  keys: readonly string[],
): void {
  removePersistedStorageKeys(storage, keys);
}
