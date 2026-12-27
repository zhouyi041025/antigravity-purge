import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SidecarApp, Response } from 'sidecar_sdk';
import { dispatchAction } from '../../lib/api.mjs';
import { purgeHome } from '../../lib/paths.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = new SidecarApp();
const htmlHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'"
};

function readAsset(name) {
  return fs.readFileSync(path.join(here, name), 'utf8');
}

app.page('/', () => new Response(readAsset('index.html'), { contentType: 'text/html; charset=utf-8', headers: htmlHeaders }));
for (const [route, [file, type]] of Object.entries({
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8'],
  '/logo.svg': ['logo.svg', 'image/svg+xml']
})) {
  app.api(route, () => new Response(readAsset(file), { contentType: type, headers: { 'Cache-Control': 'no-store' } }), 'GET');
}

app.api('/api/purge/action', (data) => {
  const home = purgeHome();
  try {
    return { ok: true, data: dispatchAction(data.action, data, { home }) };
  } catch (error) {
    return { ok: false, error: error?.message || String(error) };
  }
}, 'POST');

app.run();
