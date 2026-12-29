import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createLeaderboardHttpHandler, MAX_REQUEST_BODY_BYTES, MemoryLeaderboardStore } from '../dist-server/leaderboardApi.mjs';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR ?? '/data';
const DATA_FILE = path.join(DATA_DIR, 'leaderboard.json');
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? '*';
const MAX_SUBMITS_PER_MIN = Number(process.env.MAX_SUBMITS_PER_MINUTE ?? 20);

const store = new MemoryLeaderboardStore();
let saveTimer = null;
let saveInFlight = Promise.resolve();

async function loadFromDisk() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const count = store.importSnapshot(JSON.parse(raw));
    console.log(`[blocktro-api] loaded ${count} leaderboard records from ${DATA_FILE}`);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      console.log(`[blocktro-api] starting fresh store at ${DATA_FILE}`);
      return;
    }
    console.error('[blocktro-api] failed to load snapshot:', err);
  }
}

async function writeSnapshotAtomic() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.tmp`;
  const payload = JSON.stringify(store.exportSnapshot());
  await fs.writeFile(tmpFile, payload, 'utf8');
  await fs.rename(tmpFile, DATA_FILE);
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveInFlight = saveInFlight.then(() => writeSnapshotAtomic()).catch((err) => {
      console.error('[blocktro-api] snapshot write failed:', err);
    });
  }, 500);
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_REQUEST_BODY_BYTES + 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const handleApi = createLeaderboardHttpHandler({
  store,
  corsOrigin: CORS_ORIGIN,
  maxSubmitsPerMinute: Number.isFinite(MAX_SUBMITS_PER_MIN) ? MAX_SUBMITS_PER_MIN : 20,
  onMutate: scheduleSave,
});

await loadFromDisk();

const server = http.createServer(async (req, res) => {
  try {
    const body = req.method === 'POST' || req.method === 'PUT' ? await readRequestBody(req) : '';
    const forwardedFor = req.headers['cf-connecting-ip'] ?? req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '';
    const clientIp = Array.isArray(forwardedFor) ? forwardedFor[0] : String(forwardedFor).split(',')[0].trim();
    const out = handleApi({
      method: req.method ?? 'GET',
      url: req.url ?? '/',
      body,
      clientIp,
    });
    res.writeHead(out.status, out.headers);
    res.end(out.body);
  } catch (err) {
    const status = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 500;
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: status === 413 ? 'Payload too large' : 'Internal server error' }));
  }
});

const shutdown = async () => {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  await saveInFlight;
  await writeSnapshotAtomic().catch(() => {});
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`[blocktro-api] listening on http://${HOST}:${PORT}`);
});
