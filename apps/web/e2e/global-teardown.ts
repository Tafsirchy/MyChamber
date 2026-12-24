import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export default async function globalTeardown(): Promise<void> {
  const e2eDir = path.dirname(fileURLToPath(import.meta.url));
  const dataDir = path.resolve(e2eDir, '..', '.data');
  await fs.rm(path.join(dataDir, 'e2e-test-db.json'), { force: true });
  await fs.rm(path.join(dataDir, 'e2e-uploads'), {
    recursive: true,
    force: true,
  });
}
