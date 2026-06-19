import path from 'path';
import fs from 'fs';
import os from 'os';

export function setupTestDb(): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hazard-test-'));
  const dbFile = path.join(tmpDir, `test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  process.env.DB_PATH = dbFile;
  return dbFile;
}

export function cleanupTestDb(dbFile: string) {
  try {
    if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);
    const walFile = `${dbFile}-wal`;
    const shmFile = `${dbFile}-shm`;
    if (fs.existsSync(walFile)) fs.unlinkSync(walFile);
    if (fs.existsSync(shmFile)) fs.unlinkSync(shmFile);
    const dir = path.dirname(dbFile);
    if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
      fs.rmdirSync(dir);
    }
  } catch (err) {
    // ignore cleanup errors
  }
}
