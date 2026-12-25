import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createDemoSeedState,
  ensureDemoV2SeedContent,
} from '../seed/demo-seed';
import type { DataStore, DatabaseState } from './types';

class AsyncMutex {
  private tail: Promise<void> = Promise.resolve();

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.tail;
    this.tail = prev.then(() => gate);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

function getDefaultDbPath(): string {
  const envPath = process.env.MYCHAMBER_DB_PATH?.trim();
  if (envPath) {
    return path.resolve(envPath);
  }
  if (process.env.VERCEL) {
    // Vercel serverless filesystem is read-only except /tmp (ephemeral demo preview).
    return path.join(os.tmpdir(), 'mychamber-data', 'mychamber-db.json');
  }
  return path.resolve(process.cwd(), '.data', 'mychamber-db.json');
}

function isEnoent(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'ENOENT'
  );
}

function isTransientRenameError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null || !('code' in err)) {
    return false;
  }
  const code = (err as { code?: string }).code;
  return code === 'EPERM' || code === 'EBUSY';
}

function normalizeState(raw: Partial<DatabaseState>): DatabaseState {
  return {
    version: raw.version ?? 1,
    doctors: raw.doctors ?? [],
    memberships: raw.memberships ?? [],
    chambers: raw.chambers ?? [],
    scheduleRules: raw.scheduleRules ?? [],
    scheduleExceptions: raw.scheduleExceptions ?? [],
    holidays: raw.holidays ?? [],
    sessions: raw.sessions ?? [],
    patients: raw.patients ?? [],
    appointments: raw.appointments ?? [],
    doorRequests: raw.doorRequests ?? [],
    visits: raw.visits ?? [],
    payments: raw.payments ?? [],
    reports: raw.reports ?? [],
    contents: raw.contents ?? [],
    notifications: raw.notifications ?? [],
    auditLogs: raw.auditLogs ?? [],
    otpChallenges: raw.otpChallenges ?? [],
    undoSnapshots: raw.undoSnapshots ?? [],
  };
}

/**
 * File-backed JSON store with an in-process FIFO mutex and atomic temp-file rename writes.
 * Auto-seeds with Demo Doctor data when the JSON file does not yet exist.
 */
export class LocalJsonStore implements DataStore {
  public readonly filePath: string;
  private readonly mutex = new AsyncMutex();
  private cachedState: DatabaseState | null = null;

  constructor(filePath: string = getDefaultDbPath()) {
    this.filePath = path.resolve(filePath);
  }

  private async writeAtomic(state: DatabaseState): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    const serialized = JSON.stringify(state, null, 2);

    try {
      await fs.writeFile(tmpPath, serialized, 'utf8');
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await fs.rename(tmpPath, this.filePath);
          return;
        } catch (err) {
          lastError = err;
          if (!isTransientRenameError(err) || attempt === 2) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      }
      throw lastError;
    } catch (err) {
      await fs.rm(tmpPath, { force: true }).catch(() => undefined);
      throw err;
    }
  }

  private async loadOrSeed(): Promise<DatabaseState> {
    if (this.cachedState) {
      return this.cachedState;
    }

    try {
      const content = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(content) as Partial<DatabaseState>;
      const normalized = normalizeState(parsed);
      if (ensureDemoV2SeedContent(normalized)) {
        await this.writeAtomic(normalized);
      }
      this.cachedState = normalized;
      return this.cachedState;
    } catch (err) {
      if (!isEnoent(err)) {
        throw err;
      }
      const seeded = createDemoSeedState();
      await this.writeAtomic(seeded);
      this.cachedState = seeded;
      return this.cachedState;
    }
  }

  async read(): Promise<DatabaseState> {
    return this.mutex.runExclusive(async () => {
      const current = await this.loadOrSeed();
      return structuredClone(current);
    });
  }

  async withTransaction<T>(
    fn: (state: DatabaseState) => Promise<T> | T,
  ): Promise<T> {
    return this.mutex.runExclusive(async () => {
      const current = await this.loadOrSeed();
      const draft = structuredClone(current);
      const result = await fn(draft);
      await this.writeAtomic(draft);
      this.cachedState = draft;
      return structuredClone(result);
    });
  }
}
