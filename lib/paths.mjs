import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_VERSION = '1.0.0';
export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PLUGIN_NAME = 'antigravity-purge';

export function purgeHome(env = process.env) {
  return path.resolve(env.ANTIGRAVITY_PURGE_HOME || path.join(os.homedir(), '.antigravity-purge'));
}

export function layout(home = purgeHome()) {
  return {
    home,
    state: path.join(home, 'state.json'),
    prompt: path.join(home, 'prompt-inject.md'),
    rulesDir: path.join(home, 'rules'),
    backupsDir: path.join(home, 'backups'),
    runtimeDir: path.join(home, 'runtime'),
    injectionsDir: path.join(home, 'runtime', 'injections'),
    stopDir: path.join(home, 'runtime', 'stop'),
    audit: path.join(home, 'audit.jsonl'),
    lock: path.join(home, '.lock'),
    version: path.join(home, 'VERSION')
  };
}

export function ensureLayout(home = purgeHome()) {
  const paths = layout(home);
  for (const dir of [home, paths.rulesDir, paths.backupsDir, paths.runtimeDir, paths.injectionsDir, paths.stopDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return paths;
}
