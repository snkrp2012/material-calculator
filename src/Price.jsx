import React, { useEffect, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { convertCurrencyAmount } from './currency';
import './price.css';

/** A local display preference only: always convert the original, unrounded value. */
export default function Price({
  value, sourceCurrency = 'USD', defaultCurrency = 'CNY', settings,
  label = 'price', unit, usdPrefix = '$',
}) {
  const [currency, setCurrency] = useState(defaultCurrency);
  // A changed default resets only this display, never the underlying amount.
  useEffect(() => setCurrency(defaultCurrency), [defaultCurrency]);
  const amount = convertCurrencyAmount(value, sourceCurrency, currency, settings);
  if (amount === null) return <span className="price-unavailable">—</span>;
  const next = currency === 'USD' ? 'CNY' : 'USD';
  const nextLabel = next === 'CNY' ? 'yuan' : 'USD';
  const canConvert = convertCurrencyAmount(value, sourceCurrency, next, settings) !== null;
  const symbol = currency === 'CNY' ? '¥' : currency === 'KHR' ? '៛' : usdPrefix;
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: currency === 'KHR' ? 0 : 2,
    maximumFractionDigits: currency === 'KHR' ? 0 : 2,
  });
  return <span className="exchange-price" data-currency={currency} data-price-label={label}>
    <span className="exchange-amount">{symbol}{formatted}</span>
    <button
      type="button"
      className="price-exchange-button"
      aria-label={`Show ${label} in ${nextLabel}`}
      aria-pressed={currency !== defaultCurrency}
      disabled={!canConvert}
      title={canConvert ? `Show ${label} in ${nextLabel}. 1 USD = ${settings.currentFx} CNY. Display only.` : 'No saved exchange rate is available for this observation.'}
      onClick={() => setCurrency(next)}
    ><ArrowRightLeft size={12} /></button>
    {unit && <small className="exchange-unit">{currency}/{unit}</small>}
  </span>;
}
