import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import api from '../netlify/functions/api.js';
import { netlifyHistory } from '../server/netlify-history.js';

test('Netlify history starts with saved observations and persists updates across requests', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'alloy-'));
  const server = new BlobsServer({ directory });
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const { port } = await server.start();
  const apiURL = `http://localhost:${port}`;
  setEnvironmentContext({ apiURL, edgeURL: apiURL, uncachedEdgeURL: apiURL, siteID: 'test', token: 'test' });
  async function read() {
    const response = await api(new Request('https://example.org/api/history'));
    assert.equal(response.status, 200);
    return (await response.json()).observations;
  }
  assert.equal((await read()).length, 12);
  const quote = { status: 'fetched', source: 'https://example.org', fetchedAt: new Date().toISOString() };
  await netlifyHistory().saveMarket({ copper: { ...quote, value: 11111 } });
  await netlifyHistory().saveFreight({ ...quote, rates: [{ id: '20GP', usd: 555 }] });
  await netlifyHistory().saveMarket({ copper: { ...quote, status: 'snapshot', value: 999 } });
  const rows = await read();
  assert.ok(rows.some(row => row.series === 'copper' && row.value === 11111));
  assert.ok(rows.some(row => row.series === 'freight-20GP' && row.value === 555));
});
