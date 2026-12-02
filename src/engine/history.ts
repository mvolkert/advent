import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { HistoryStatus, HistoryStore } from '../types.js';

/**
 * Returns local calendar date in YYYY-MM-DD format.
 */
export function getTodayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Persists daily per-calendar, per-profile participation status in JSON.
 */
export class HistoryManager {
  private store: HistoryStore;

  constructor(private readonly filePath: string) {
    this.store = this.load();
  }

  private load(): HistoryStore {
    if (!existsSync(this.filePath)) {
      return {};
    }
    try {
      const raw = readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as HistoryStore) : {};
    } catch {
      return {};
    }
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(this.store, null, 2), 'utf-8');
  }

  isDone(dateKey: string, calendarId: string, profileId: string): boolean {
    return this.store[dateKey]?.[calendarId]?.[profileId]?.status === 'submitted';
  }

  record(
    dateKey: string,
    calendarId: string,
    profileId: string,
    status: HistoryStatus,
    note?: string,
  ): void {
    this.store[dateKey] ??= {};
    this.store[dateKey][calendarId] ??= {};
    this.store[dateKey][calendarId][profileId] = {
      status,
      timestamp: new Date().toISOString(),
      ...(note ? { note } : {}),
    };
    this.save();
  }
}
