import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CircleHelp, Package, RefreshCw, Settings2, Ship } from 'lucide-react';
import { freightReference, freightValidity } from './freight';
import Price from './Price';
import './freight.css';

const date = value => new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

export default function FreightPanel({ freight, mode, settings, onEdit }) {
  const [listing, setListing] = useState(freightReference);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const validity = freightValidity(listing);
  const price = (value, label, sourceCurrency = 'USD') => <Price value={value} sourceCurrency={sourceCurrency} defaultCurrency={sourceCurrency} settings={settings} label={label} usdPrefix="US$" />;
  async function refresh(signal) {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/freight', { signal });
      if (!response.ok) throw new Error('Freight service unavailable');
      const data = await response.json();
      if (data.origin !== 'Shanghai' || data.destination !== 'Sihanoukville'
        || data.currency !== 'USD' || !Array.isArray(data.rates) || data.rates.length !== 3
        || data.rates.some(r => !Number.isFinite(r.usd) || r.usd <= 0)
        || !Array.isArray(data.surcharges)) throw new Error('Unexpected freight listing response');
      setListing(data); setError(data.error ?? '');
    } catch (e) {
      if (e.name !== 'AbortError') setError('Unable to refresh UFSOO. Showing the labeled 22 Dec 2026 snapshot; verify the source before booking.');
    } finally { if (!signal?.aborted) setLoading(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    return () => controller.abort();
  }, []);
  return <section className="panel freight-panel" aria-labelledby="freight-heading">
    <div className="freight-heading">
      <span className="pale-icon"><Ship size={20} /></span>
      <div>
        <h2 id="freight-heading">Ocean freight · Shanghai → Sihanoukville</h2>
        <p>UFSOO listing · carrier {listing.carrier} · via {listing.via} · listed transit {listing.transitDays} days · source currency USD</p>
      </div>
      <span className="freight-status">{listing.status === 'fetched' ? 'Fetched listing' : 'Dated snapshot'}</span>
    </div>
    <div className="freight-validity">
      <span><strong>Effective:</strong> {date(listing.effectiveAt)}</span>
      <span><strong>Expires:</strong> {date(listing.expiresAt)}</span>
      <span className={validity === 'within-listed-dates' ? 'within-dates' : 'outside-dates'}>
        {validity === 'expired' ? 'Expired — request a new quote' : validity === 'not-yet-effective' ? 'Not yet effective' : validity === 'within-listed-dates' ? 'Within listed dates · availability unconfirmed' : 'Validity not confirmed'}
      </span>
      <button className="text-button" onClick={() => refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'spinning' : ''} />{loading ? 'Checking listing…' : 'Refresh freight'}</button>
    </div>
    {error && <p className="freight-fetch-error" role="status">{error}</p>}
    <div className="freight-prices">
      {listing.rates.map(rate => <article className="freight-price-card" key={rate.id}>
        <div><Package size={17} /><h3>{rate.label}</h3><span>{rate.type}</span></div>
        <p className="freight-price"><strong>{price(rate.usd, `ocean freight ${rate.id}`)}</strong><span>/ container</span></p>
        <p className="freight-original">Listed ocean freight only · CNY surcharges separate</p>
      </article>)}
    </div>
    <details className="freight-surcharges">
      <summary>View {listing.surcharges.length} listed surcharges · source CNY · not included above</summary>
      <p>Values below come from the source’s CNY container columns; ↔ converts each displayed price. Merged-cell fees do not specify whether they apply per bill of lading, shipment or container; confirm the billing basis with the agent.</p>
      <div className="freight-surcharge-scroll"><table aria-label="UFSOO listed surcharges in CNY">
        <thead><tr><th>Charge</th><th>20GP</th><th>40GP</th><th>40HQ</th><th>Source basis</th></tr></thead>
        <tbody>{listing.surcharges.map(charge => <tr key={charge.code}>
          <td>{charge.code}</td>
          {charge.byContainer
            ? ['20GP', '40GP', '40HQ'].map(id => <td key={id}>{price(charge.byContainer[id], `${charge.code} ${id} surcharge`, 'CNY')}</td>)
            : <td colSpan={3}>{price(charge.amount, `${charge.code} surcharge`, 'CNY')} · listed as one merged value</td>}
          <td>{charge.byContainer ? 'Container-specific columns' : 'Billing basis not stated'}</td>
        </tr>)}</tbody>
      </table></div>
    </details>
    <div className="freight-disclaimer">
      <CircleHelp size={16} />
      <p><strong>Listing, not a confirmed booking or all-in quote.</strong> The ocean rates exclude the separately listed surcharges above. Confirm availability, sailing, payload and heavy-metal restrictions, destination charges, insurance, clearance, duty and VAT with the agent. Container prices are not per-tonne prices. LCL is not quoted on this page.</p>
    </div>
    <div className="freight-actions">
      <div>
        <a href={listing.source} target="_blank" rel="noreferrer">View UFSOO listing & agent <ArrowUpRight size={13} /></a>
      </div>
      <span className="freight-applied">In your calculation: <strong>{mode === 'supplier' ? 'Included in quoted CIF' : freight > 0 ? <>{price(freight, 'entered ocean freight')}{' / shipment'}</> : 'Not entered'}</strong></span>
      <button className="button compact" onClick={onEdit}><Settings2 size={14} />Enter freight quote</button>
    </div>
    <p className="freight-no-auto">
      {listing.status === 'fetched' && listing.fetchedAt ? `Retrieved ${new Date(listing.fetchedAt).toLocaleString()}. ` : 'Snapshot observed 22 Dec 2026. '}
      Rates are cached for 15 minutes. Refreshing does not extend the listed expiry date. No fees are added automatically: enter confirmed whole-shipment ocean freight in USD in Settings and account for confirmed CNY surcharges separately.
    </p>
  </section>;
}
