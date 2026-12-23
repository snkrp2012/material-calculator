import { parseDocument } from 'htmlparser2';
import { fetchText } from './market.js';
import { freightReference } from '../src/freight.js';

function nodes(root, predicate) {
  const result = [];
  const visit = node => {
    if (predicate(node)) result.push(node);
    if (!['script', 'style', 'noscript', 'template'].includes(node.name)) (node.children ?? []).forEach(visit);
  };
  visit(root);
  return result;
}
function text(node) {
  if (node.type === 'text') return node.data;
  if (['script', 'style', 'noscript', 'template'].includes(node.name)) return '';
  return (node.children ?? []).map(text).join(' ').replace(/\s+/g, ' ').trim();
}
const classIs = (node, name) => (node.attribs?.class ?? '').split(/\s+/).includes(name);
const cells = row => (row.children ?? []).filter(n => n.name === 'td' || n.name === 'th');
function number(value) {
  if (!/^\d+(?:,\d{3})*(?:\.\d+)?$/.test(value)) throw new Error('Invalid public freight price');
  const amount = Number(value.replaceAll(',', ''));
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Invalid freight amount');
  return amount;
}
function isoDate(value) {
  if (!/^\d{4}\/\d{2}\/\d{2}$/.test(value)) throw new Error('Missing listing validity dates');
  const date = value.replaceAll('/', '-');
  if (new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Invalid listing validity date');
  return date;
}

export function parseFreightListing(html) {
  const root = parseDocument(html, { decodeEntities: true });
  const cards = nodes(root, n => classIs(n, 'pricing'));
  const rates = freightReference.rates.map(type => {
    const card = cards.find(n => nodes(n, c => c.name === 'h6').some(n => text(n) === type.id));
    const price = card && nodes(card, n => classIs(n, 'price'))[0];
    if (!price || !text(card).includes('$')) throw new Error(`Public ${type.id} USD price is unavailable`);
    const usd = number(text(price));
    if (usd <= 0) throw new Error('Freight quote must be positive');
    return { ...type, usd };
  });
  const fields = {};
  const detailRows = nodes(root, n => n.name === 'tr');
  for (const row of detailRows) {
    const values = cells(row).map(text);
    if (['POL', 'VIA', 'ETC|ETD', 'Currency', 'Effective date'].includes(values[0])) {
      for (let i = 0; i + 1 < values.length; i += 2) fields[values[i]] = values[i + 1];
    }
  }
  if (fields.POL !== 'Shanghai' || fields.POD !== 'Sihanoukville' || fields.Currency !== 'USD') {
    throw new Error('Listing route or currency does not match Shanghai → Sihanoukville in USD');
  }
  const surchargeTable = nodes(root, n => n.name === 'table').find(table => {
    const header = nodes(table, n => n.name === 'thead')[0];
    return header && ['Currency', '20GP', '40GP', '40HQ'].every(value => text(header).includes(value));
  });
  if (!surchargeTable) throw new Error('Public surcharge table is unavailable');
  const surcharges = nodes(surchargeTable, n => n.name === 'tr').filter(row => cells(row)[0]?.name === 'td').map(row => {
    const columns = cells(row);
    const values = columns.map(text);
    if (!/^[A-Z]{2,8}$/.test(values[0]) || values[1] !== 'CNY') throw new Error('Unexpected surcharge code or currency');
    if (columns.length === 5 && columns.slice(2).every(n => !n.attribs?.colspan)) {
      return { code: values[0], currency: 'CNY', byContainer: Object.fromEntries(['20GP', '40GP', '40HQ'].map((id, index) => [id, number(values[index + 2])])) };
    }
    if (columns.length === 3 && Number(columns[2].attribs?.colspan) > 1) {
      // A merged cell is not proof of per-B/L or per-container billing.
      return { code: values[0], currency: 'CNY', amount: number(values[2]) };
    }
    throw new Error('Surcharge table format changed');
  });
  if (!surcharges.length) throw new Error('No publicly listed surcharges');
  const effectiveAt = isoDate(fields['Effective date']);
  const expiresAt = isoDate(fields['Expiry date']);
  if (expiresAt < effectiveAt) throw new Error('Invalid listing date range');
  const transitDays = Number(fields.TT);
  if (!Number.isInteger(transitDays) || transitDays <= 0 || transitDays > 365) throw new Error('Invalid listed transit time');
  return {
    ...freightReference, rates, surcharges, effectiveAt, expiresAt, transitDays,
    via: fields.VIA, carrier: fields.Carrier, schedule: fields['ETC|ETD'],
    status: 'fetched', fetchedAt: new Date().toISOString(), checkedAt: new Date().toISOString().slice(0, 10),
  };
}

let cache;
let inFlight;
export async function getFreightListing() {
  if (cache && Date.now() - cache.at < (cache.data.status === 'fetched' ? 15 * 60 * 1000 : 60 * 1000)) return cache.data;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    let data;
    try { data = parseFreightListing(await fetchText(freightReference.source)); }
    catch (error) { data = { ...structuredClone(freightReference), error: `${error.message}. Showing the 22 Dec 2026 snapshot, not a fresh quote.` }; }
    cache = { at: Date.now(), data };
    return data;
  })();
  try { return await inFlight; } finally { inFlight = null; }
}
