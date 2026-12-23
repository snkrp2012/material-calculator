import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, CalendarDays, CircleHelp, Database, History, RefreshCw, Save, TrendingUp } from 'lucide-react';
import Price from './Price';
import { historyCsv, historyRows, historySeries } from './history';
import './history.css';

const dayLabel = day => new Date(day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortDay = day => new Date(day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const number = (value, digits = 2) => Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function HistoryChart({ rows, series, currency }) {
  const points = rows.map((row, index) => ({ ...row, index })).filter(row => row.value !== null);
  const fx = series.group === 'fx';
  const unit = fx ? 'CNY per USD' : `${currency} / ${series.unit}`;
  if (!points.length) return <div className="history-chart-empty"><History size={28} /><h3>No saved prices in this period</h3><p>Earlier days stay empty. Save today's prices to begin building real history.</p></div>;
  const values = points.map(row => row.value);
  const low = Math.min(...values), high = Math.max(...values);
  const padding = Math.max((high - low) * 0.2, high * 0.01, 0.01);
  const min = low - padding, max = high + padding;
  const x = index => 95 + (rows.length > 1 ? index / (rows.length - 1) * 740 : 370);
  const y = value => 25 + (max - value) / (max - min) * 155;
  const segments = [];
  let segment = [];
  for (const row of rows.map((row, index) => ({ ...row, index }))) {
    if (row.value === null) { if (segment.length) segments.push(segment); segment = []; }
    else segment.push(row);
  }
  if (segment.length) segments.push(segment);
  return <figure className="history-chart">
    <svg viewBox="0 0 880 220" role="img" aria-label={`${series.label} observed history, ${points.length} saved days, ${unit}`}>
      <title>{series.label}: saved observations only. Missing days are not interpolated.</title>
      {[max, (min + max) / 2, min].map((value, i) => <g key={i}>
        <line x1="95" x2="835" y1={y(value)} y2={y(value)} className="history-grid-line" />
        <text x="80" y={y(value) + 4} textAnchor="end" className="history-axis-label">{number(value, fx ? 4 : 2)}</text>
      </g>)}
      {segments.filter(group => group.length > 1).map((group, i) => <polyline key={i} points={group.map(row => `${x(row.index)},${y(row.value)}`).join(' ')} className="history-chart-line" />)}
      {points.map(row => <circle key={row.day} cx={x(row.index)} cy={y(row.value)} r="5" className="history-chart-dot">
        <title>{dayLabel(row.day)}: {number(row.value, fx ? 4 : 2)} {unit}. Source date: {row.observation.sourceDate || 'not supplied'}.</title>
      </circle>)}
      {rows.length > 0 && <>
        <text x="95" y="207" className="history-axis-label">{shortDay(rows[0].day)}</text>
        <text x="835" y="207" textAnchor="end" className="history-axis-label">{shortDay(rows[rows.length - 1].day)}</text>
      </>}
    </svg>
    <figcaption>{unit} · {points.length === 1 ? 'One saved day — a trend needs more observations.' : 'Lines connect consecutive saved days only; gaps mean no data.'}</figcaption>
  </figure>;
}

export default function HistoryPanel({ settings, currency, refreshKey }) {
  const [history, setHistory] = useState(null);
  const [seriesId, setSeriesId] = useState('aluminum');
  const [range, setRange] = useState('7');
  const [displayCurrency, setDisplayCurrency] = useState(currency === 'USD' ? 'USD' : 'CNY');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const series = historySeries.find(item => item.id === seriesId);
  const rows = historyRows(history, seriesId, range, displayCurrency);
  const observed = rows.filter(row => row.observation);
  const visible = rows.filter(row => row.value !== null);
  const latest = observed[observed.length - 1];
  const change = visible.length > 1 ? (visible[visible.length - 1].value / visible[0].value - 1) * 100 : null;
  async function load(collect = false, signal) {
    collect ? setSaving(true) : setLoading(true);
    setError(''); setMessage('');
    try {
      const response = await fetch(collect ? '/api/history/collect' : '/api/history', { method: collect ? 'POST' : 'GET', signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'History service unavailable');
      if (data.version !== 1 || !Array.isArray(data.observations)) throw new Error('Unexpected saved-history response');
      setHistory(data);
      if (collect) setMessage(data.observations.length ? 'Saved the latest available observations. Unavailable sources and fallback snapshots were not added.' : 'No fresh source prices are available yet. No historical prices were invented.');
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message === 'Failed to fetch' ? 'History service is unavailable. Your current quotation is unaffected.' : e.message);
    } finally {
      if (!signal?.aborted) { setLoading(false); setSaving(false); }
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    load(false, controller.signal);
    return () => controller.abort();
  }, [refreshKey]);
  function exportHistory() {
    if (!history) return;
    const url = URL.createObjectURL(new Blob([historyCsv(history)], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'alloy-saved-price-history.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function valueFor(row, label) {
    if (!row?.observation) return <span className="history-no-data">No data</span>;
    if (series.group === 'fx') return <span className="history-rate">{number(row.value, 4)} CNY / USD</span>;
    if (row.missingFx) return <span className="history-no-data">No saved FX · view USD</span>;
    return <Price value={row.observation.value} sourceCurrency="USD" defaultCurrency={displayCurrency} settings={{ ...settings, currentFx: row.fx?.value ?? 0 }} label={label} />;
  }
  return <section className="history-page" aria-label="Saved price history">
    <div className="history-intro">
      <div><span className="pale-icon"><Database size={20} /></span><div><h2>Your price history starts today</h2><p>Real observations saved on this server. No invented or backfilled past prices.</p></div></div>
      <div className="history-actions">
        <button className="button" onClick={exportHistory} disabled={!history?.observations.length}><ArrowDownToLine size={15} />Export saved history</button>
        <button className="button primary" onClick={() => load(true)} disabled={saving || loading}><Save size={15} />{saving ? 'Saving current prices…' : 'Save latest prices'}</button>
      </div>
    </div>
    {error && <div className="notice amber" role="alert"><CircleHelp size={17} /><span>{error}</span></div>}
    {message && <div className="notice" role="status"><Save size={17} /><span>{message}</span></div>}
    {history?.collection?.error && <div className="notice amber" role="alert"><CircleHelp size={17} /><span>History storage warning: {history.collection.error}</span></div>}
    {Boolean(history?.collection?.warnings?.length) && <div className="notice amber"><CircleHelp size={17} /><span>{history.collection.warnings.join(' ')}</span></div>}
    <div className="history-metrics">
      <article className="panel"><CalendarDays size={18} /><small>RECORDING STARTED</small><strong>{history ? dayLabel(history.startedAt) : loading ? 'Loading…' : 'Not available'}</strong><p>Earlier dates have no saved data</p></article>
      <article className="panel"><Database size={18} /><small>SAVED DAYS · SELECTED PERIOD</small><strong>{observed.length}</strong><p>Latest successful observation per UTC day</p></article>
      <article className="panel"><TrendingUp size={18} /><small>CHANGE · SAVED POINTS</small><strong>{change === null ? 'Need 2 saved days' : `${change > 0 ? '+' : ''}${number(change)}%`}</strong><p>Not a claim about unsaved market history</p></article>
    </div>
    <section className="panel history-data-panel">
      <div className="history-controls">
        <label>Price<select aria-label="History price" value={seriesId} onChange={e => setSeriesId(e.target.value)}>{historySeries.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <div className="history-ranges" role="group" aria-label="History period">{[['1', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All saved']].map(([value, label]) => <button key={value} aria-pressed={range === value} onClick={() => setRange(value)}>{label}</button>)}</div>
        <label>Chart currency<select aria-label="History currency" value={series.group === 'fx' ? 'CNY' : displayCurrency} disabled={series.group === 'fx'} onChange={e => setDisplayCurrency(e.target.value)}><option value="CNY">CNY · Yuan</option><option value="USD">USD</option></select></label>
        <button className="icon-button" aria-label="Reload saved history" title="Reload saved history" disabled={loading || saving} onClick={() => load()}><RefreshCw size={17} className={loading ? 'spinning' : ''} /></button>
      </div>
      <div className="history-chart-heading"><div><h3>{series.label}</h3><p>Observed dates in UTC · {series.group === 'fx' ? 'SMM RMB base rate' : `${series.unit === 'tonne' ? 'Per tonne' : 'Per container'} · source values stored in USD`}</p></div><div><small>Latest saved observation</small><strong>{valueFor(latest, `latest saved ${series.label}`)}</strong></div></div>
      <HistoryChart rows={rows} series={series} currency={displayCurrency} />
      <div className="history-table-scroll"><table aria-label="Saved history observations">
        <thead><tr><th>Observed day · UTC</th><th>Source quote date / validity</th><th>{series.group === 'fx' ? 'Exchange rate' : `Price · ${displayCurrency}/${series.unit}`}</th><th>Saved source / conversion</th></tr></thead>
        <tbody>{[...rows].reverse().map(row => <tr key={row.day}>
          <td>{dayLabel(row.day)}</td>
          <td>{!row.observation ? '—' : series.group === 'freight'
            ? `${dayLabel(row.observation.effectiveAt)} – ${dayLabel(row.observation.expiresAt)} (listed)`
            : row.observation.sourceDate ? dayLabel(row.observation.sourceDate) : 'Not supplied by source'}</td>
          <td>{valueFor(row, `${series.label} on ${row.day}`)}</td>
          <td>{row.observation ? <><a href={row.observation.source} target="_blank" rel="noreferrer">{series.group === 'freight' ? 'UFSOO' : 'SMM'}<ArrowUpRight size={12} /></a>
            <small>Retrieved {new Date(row.observation.observedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC</small>
            {series.group !== 'fx' && <small>{row.fx ? `Saved FX: ${number(row.fx.value, 4)} CNY/USD · source date ${row.fx.sourceDate || 'not supplied'}` : 'No exchange rate saved for this day'}</small>}
          </> : <span className="history-no-data">Not recorded</span>}</td>
        </tr>)}</tbody>
      </table>{rows.length === 0 && <p className="history-table-empty">No observations saved for this price yet.</p>}</div>
    </section>
    <div className="notice history-explanation"><CircleHelp size={18} /><div>
      <strong>How recording works</strong>
      <p>Current public aluminum, copper, SMM USD/CNY and three UFSOO base freight rates are saved on successful refresh. Collection also runs at server startup and hourly while the server is running. Missed days stay empty; this is not a licensed historical feed.</p>
      <p>Yuan history uses the exchange rate saved on the same observed day, never today's rate for old observations. Copper history stores the fetched USD benchmark, not the manually reported ¥97,750 reference; a converted value can differ by a few cents. Quote dates and freight validity are shown separately from observed dates. Freight surcharges are not tracked here.</p>
      <p>History is stored on this server's disk, not only in your browser. Keep the server data file on persistent storage and export a backup. Provider responses may be cached for 15 minutes.</p>
    </div></div>
  </section>;
}
