import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { snapshot, sources } from '../src/data.js';
import { fetchText, parseHeadline, parseRmbRate } from './market.js';
import { getFreightListing } from './freight.js';
import { createHistoryStore } from './history.js';

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data:; connect-src 'self'; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  });
  next();
});
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const history = createHistoryStore(process.env.HISTORY_FILE || path.join(root, 'data', 'price-history.json'));
let historyError = '';
let lastAttemptAt = null;
let collection;
let collectionWarnings = [];
async function saveHistory(action) {
  try { await action(); historyError = ''; }
  catch (error) { historyError = error.message; console.warn('Price history:', error.message); }
}
let cached;
let inFlight;
async function getMarket() {
  if (cached && Date.now() - cached.at < 15 * 60 * 1000) return cached.data;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const data = structuredClone(snapshot);
    await Promise.all(['aluminum', 'copper', 'fx'].map(async key => {
      try {
        if (key === 'fx') {
          data.fx = { ...snapshot.fx, ...parseRmbRate(await fetchText(sources.fx)), status: 'fetched', source: sources.fx };
        } else {
          data[key] = { ...snapshot[key], ...parseHeadline(await fetchText(sources[key]), key), status: 'fetched' };
        }
        data[key].fetchedAt = new Date().toISOString();
      } catch (error) {
        data[key].error = `${error.message}. Showing the dated reference snapshot, not a live price.`;
      }
    }));
    data.checkedAt = new Date().toISOString();
    cached = { at: Date.now(), data };
    return data;
  })();
  try { return await inFlight; } finally { inFlight = null; }
}
app.get('/api/market', async (_req, res) => {
  try {
    const data = await getMarket();
    await saveHistory(() => history.saveMarket(data));
    res.set('Cache-Control', 'no-store').json(data);
  }
  catch { res.status(502).json({ error: 'Market providers unavailable' }); }
});
app.get('/api/health', (_req, res) => res.set('Cache-Control', 'no-store').json({ ok: true }));
app.get('/api/freight', async (_req, res) => {
  try {
    const data = await getFreightListing();
    await saveHistory(() => history.saveFreight(data));
    res.set('Cache-Control', 'no-store').json(data);
  }
  catch { res.status(502).json({ error: 'Freight listing unavailable' }); }
});
async function collectHistory() {
  if (collection) return collection;
  lastAttemptAt = new Date().toISOString();
  collection = (async () => {
    const [market, freight] = await Promise.all([getMarket(), getFreightListing()]);
    collectionWarnings = [];
    for (const series of ['aluminum', 'copper', 'fx']) {
      if (market[series].status !== 'fetched') collectionWarnings.push(`${series}: source unavailable; fallback snapshot was not saved as a live observation.`);
    }
    if (freight.status !== 'fetched') collectionWarnings.push('Freight: source unavailable; fallback snapshot was not saved.');
    await saveHistory(() => history.saveMarket(market));
    await saveHistory(() => history.saveFreight(freight));
  })();
  try { await collection; } finally { collection = null; }
}
async function historyResponse(res) {
  try {
    const saved = await history.read();
    res.set('Cache-Control', 'no-store').json({
      ...saved,
      collection: { lastAttemptAt, running: Boolean(collection), error: historyError || null, warnings: collectionWarnings, intervalMinutes: 60 },
    });
  } catch (error) { res.status(503).json({ error: error.message }); }
}
app.get('/api/history', (_req, res) => historyResponse(res));
app.post('/api/history/collect', async (_req, res) => {
  try { await collectHistory(); await historyResponse(res); }
  catch { res.status(502).json({ error: 'Could not retrieve current prices. Existing history has not been changed.' }); }
});
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(express.static(path.join(root, 'dist'), {
  setHeaders(res, file) {
    res.set('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
  },
}));
app.get('*', (req, res, next) => {
  if (path.extname(req.path)) return res.status(404).send('Not found');
  res.set('Cache-Control', 'no-cache').sendFile(path.join(root, 'dist', 'index.html'), error => {
    if (error) next(error);
  });
});
app.use((error, _req, res, _next) => {
  console.error('Request failed:', error.message);
  if (!res.headersSent) res.status(error.status || 500).json({ error: 'Request could not be completed' });
});
const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer between 0 and 65535');
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Alloy API: http://localhost:${server.address().port}`);
  collectHistory().catch(error => console.warn('Initial history collection:', error.message));
});
// Runs only while this Node server is running. No missed-day backfill is attempted.
const collectionTimer = setInterval(() => collectHistory().catch(error => console.warn('History collection:', error.message)), 60 * 60 * 1000);
collectionTimer.unref();
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearInterval(collectionTimer);
  const deadline = setTimeout(() => process.exit(1), 20000);
  deadline.unref();
  await Promise.all([
    new Promise(resolve => server.close(resolve)),
    collection?.catch(error => console.warn('Final history collection:', error.message)),
  ]);
  // Waiting on the store queue also drains writes triggered by source requests.
  await history.read().catch(() => {});
  clearTimeout(deadline);
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
