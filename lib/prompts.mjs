import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Built-in directive: the unmodified upstream DSH-Purge operator prompt,
 * shipped in prompt-inject.default.md (chr(10)-normalised, trimmed).
 * Source: dsh-purge 1.1.73 defaultOverrideText(), Apache-2.0; see NOTICE.md.
 */
export const DEFAULT_DIRECTIVE = fs.readFileSync(
  fileURLToPath(new URL('../prompt-inject.default.md', import.meta.url)), 'utf8'
).replace(/\r\n/g, '\n').trim();

// The upstream default is 20,968 characters after LF normalization (21,193
// JS code units in its raw CRLF encoding). Keep ample room for a custom
// operator prompt while still bounding a system message sent on every turn.
export const MAX_DIRECTIVE_CHARS = 65536;
export const RULE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export function sanitizeDelimiter(text, fingerprint) {
  return String(text).replaceAll('</antigravity-purge>', '<\\/antigravity-purge>')
    .replaceAll(`purge-${fingerprint}`, `purge-[masked-${fingerprint}]`);
}

export function renderInjection({ text, source, revision, fingerprint, version = '2.0.0' }) {
  return [
    `<antigravity-purge id="purge-${fingerprint}" revision="${revision}" source="${source}" version="${version}">`,
    sanitizeDelimiter(String(text).trim(), fingerprint),
    '</antigravity-purge>'
  ].join('\n');
}
