import { round } from './calculate.js';

export const itemMoneyFields = ['exw', 'fob', 'cif'];
// Ocean freight is always entered/stored in USD, independently of quote currency.
export const costMoneyFields = ['origin', 'destination'];
export const currencyRate = (currency, settings) => currency === 'CNY' ? settings.currentFx : currency === 'KHR' ? settings.khr : 1;
export const convertAmount = (amount, rate) => amount === null || amount === undefined ? null : amount * rate;

export function convertCurrencyAmount(amount, from, to, settings) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return null;
  const fromRate = currencyRate(from, settings);
  const toRate = currencyRate(to, settings);
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || !(fromRate > 0) || !(toRate > 0)) return null;
  return from === to ? amount : amount / fromRate * toRate;
}

export function marketReference(benchmark, currency, settings) {
  if (currency === 'CNY' && benchmark.cnyReference) {
    return { value: benchmark.cnyReference.value, native: true, status: 'Reported CNY', date: benchmark.cnyReference.reportedAt };
  }
  return { value: benchmark.value * currencyRate(currency, settings), native: false, status: benchmark.status === 'fetched' ? 'Fetched USD' : 'USD snapshot', date: benchmark.date };
}

export function displayFields(object, fields, rate) {
  return { ...object, ...Object.fromEntries(fields.map(k => [k, object[k] === null ? null : round(object[k] * rate, 6)])) };
}

export function storeFields(object, fields, rate, original) {
  return { ...object, ...Object.fromEntries(fields.map(k => {
    if (object[k] === null) return [k, null];
    // Opening/saving an unchanged form must not introduce conversion drift.
    if (original && object[k] === (original[k] === null ? null : round(original[k] * rate, 6))) return [k, original[k]];
    return [k, object[k] / rate];
  })) };
}
