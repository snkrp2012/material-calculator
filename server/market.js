import { Parser } from 'htmlparser2';

function visibleTextFromHtml(html) {
  let visibleText = '';
  let ignored = 0;
  const excluded = new Set(['script', 'style', 'noscript', 'head']);
  const parser = new Parser({
    onopentag(name) { if (excluded.has(name)) ignored++; },
    onclosetag(name) { if (excluded.has(name)) ignored--; },
    ontext(text) { if (!ignored) visibleText += text + ' '; },
  }, { decodeEntities: true });
  parser.write(html);
  parser.end();
  return visibleText.replace(/\s+/g, ' ');
}

export function parseRmbRate(html) {
  const text = visibleTextFromHtml(html);
  const match = text.match(/RMB\s+Base\s+Rates\s*\/\s*USD\s*\/\s*CNY\s+(\d+(?:\.\d+)?)/i);
  if (!match) throw new Error('Public SMM USD/CNY headline is unavailable');
  const cny = Number(match[1]);
  if (!Number.isFinite(cny) || cny <= 0 || cny > 100) throw new Error('Invalid SMM USD/CNY rate');
  return { cny, date: text.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0] ?? null };
}

export function parseHeadline(html, metal) {
  const text = visibleTextFromHtml(html);
  const label = metal === 'aluminum' ? 'SMM A00 Aluminum Ingot' : 'SMM 1# Copper Cathode';
  // Read only the public headline. Do not use hidden app state or gated tables.
  const start = text.indexOf(label);
  if (start < 0) throw new Error('Public benchmark headline is unavailable');
  const section = text.slice(start + label.length, start + label.length + 500);
  const match = section.match(/([\d,]+(?:\.\d+)?)\s*USD\s*\/\s*(?:tonne|mt)\s*([+\-−]?\s*[\d,.]+)?\s*([+\-−]?\s*[\d.]+)?\s*%/i);
  if (!match) throw new Error('Public headline format changed or requires sign-in');
  const value = Number(match[1].replaceAll(',', ''));
  if (!Number.isFinite(value) || value <= 0) throw new Error('Invalid benchmark value');
  const dates = [...text.matchAll(/\b20\d{2}-\d{2}-\d{2}\b/g)].map(m => m[0]);
  const date = dates[0] ?? null;
  // SMM may concatenate the change and percent. Price/date only are dependable.
  return { value, date, change: null, percent: null, unit: 'USD/tonne' };
}

export async function fetchText(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'AlloyCalculator/1.0 (public benchmark reference)', Accept: 'text/html,application/json' } });
    if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
    return await response.text();
  } finally { clearTimeout(timeout); }
}
