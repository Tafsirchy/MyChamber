import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DomainError } from '../services/booking-service';

export interface FileStore {
  readonly baseDir: string;
  save(relativePath: string, buffer: Buffer): Promise<string>;
  read(relativePath: string): Promise<Buffer>;
  remove(relativePath: string): Promise<void>;
  exists(relativePath: string): Promise<boolean>;
}

function getDefaultUploadsDir(): string {
  const envDir = process.env.MYCHAMBER_UPLOADS_DIR?.trim();
  if (envDir) {
    return path.resolve(envDir);
  }
  if (process.env.VERCEL) {
    // Vercel serverless filesystem is read-only except /tmp (ephemeral demo preview).
    return path.join(os.tmpdir(), 'mychamber-data', 'uploads');
  }
  return path.resolve(process.cwd(), '.data', 'uploads');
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

/**
 * Private filesystem adapter storing medical reports and prescriptions under
 * gitignored `.data/uploads/` with strict path-traversal protection and atomic writes.
 */
export class LocalFileStore implements FileStore {
  public readonly baseDir: string;

  constructor(baseDir: string = getDefaultUploadsDir()) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(relativePath: string): {
    absolutePath: string;
    normalizedRelativePath: string;
  } {
    if (
      !relativePath ||
      typeof relativePath !== 'string' ||
      relativePath.includes('\0')
    ) {
      throw new DomainError(
        'INVALID_STORAGE_PATH',
        'Invalid storage path.',
        400,
      );
    }

    const forwardSlashed = relativePath.replace(/\\/g, '/').trim();
    if (
      !forwardSlashed ||
      forwardSlashed.startsWith('/') ||
      /^[a-zA-Z]:/.test(forwardSlashed)
    ) {
      throw new DomainError(
        'INVALID_STORAGE_PATH',
        'Storage path must be relative to the private uploads directory.',
        400,
      );
    }

    const segments = forwardSlashed.split('/');
    if (
      segments.some(
        (seg) => seg.length === 0 || seg === '.' || seg === '..',
      )
    ) {
      throw new DomainError(
        'INVALID_STORAGE_PATH',
        'Storage path contains disallowed traversal segments.',
        400,
      );
    }

    const absolutePath = path.resolve(this.baseDir, ...segments);
    const relativeToBase = path.relative(this.baseDir, absolutePath);
    if (
      !relativeToBase ||
      relativeToBase.startsWith('..') ||
      path.isAbsolute(relativeToBase)
    ) {
      throw new DomainError(
        'INVALID_STORAGE_PATH',
        'Resolved storage path escapes the private uploads directory.',
        400,
      );
    }

    return {
      absolutePath,
      normalizedRelativePath: segments.join('/'),
    };
  }

  async save(relativePath: string, buffer: Buffer): Promise<string> {
    const { absolutePath, normalizedRelativePath } =
      this.resolveSafePath(relativePath);
    const dir = path.dirname(absolutePath);
    await fs.mkdir(dir, { recursive: true });

    const tmpPath = `${absolutePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(tmpPath, buffer);
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await fs.rename(tmpPath, absolutePath);
          return normalizedRelativePath;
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

  async read(relativePath: string): Promise<Buffer> {
    const { absolutePath } = this.resolveSafePath(relativePath);
    try {
      return await fs.readFile(absolutePath);
    } catch (err) {
      if (isEnoent(err)) {
        throw new DomainError(
          'FILE_NOT_FOUND',
          'Requested private file could not be found.',
          404,
        );
      }
      throw err;
    }
  }

  async remove(relativePath: string): Promise<void> {
    const { absolutePath } = this.resolveSafePath(relativePath);
    await fs.rm(absolutePath, { force: true });
  }

  async exists(relativePath: string): Promise<boolean> {
    const { absolutePath } = this.resolveSafePath(relativePath);
    try {
      await fs.access(absolutePath);
      return true;
    } catch {
      return false;
    }
  }
}
