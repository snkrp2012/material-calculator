import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownToLine, ArrowRight, ArrowRightLeft, ArrowUpRight, BadgeCheck, Calculator, Check, ChevronDown, CircleHelp, ClipboardList, Copy, FileText, Globe2, History, Layers3, Menu, Package, Pencil, Plus, Printer, RefreshCw, Search, Settings2, ShieldCheck, Ship, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { initialItems, initialSettings, snapshot, sources } from './data';
import { calculate, quoteCsv } from './calculate';
import { convertAmount, currencyRate, displayFields, storeFields, itemMoneyFields, costMoneyFields, marketReference } from './currency';
import FreightPanel from './FreightPanel';
import Price from './Price';
import HistoryPanel from './HistoryPanel';
import { freightReference } from './freight';
import './styles.css';
import './refinements.css';
import './brand.css';

const num = (n, digits = 2) => n === null || n === undefined ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const date = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Date not supplied';
// New tonne-based template; leave previous cable quotations untouched in v1.
const key = 'alloy-quotation-tonnes-v2';
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (!saved || !Array.isArray(saved.items) || !saved.settings) return null;
    const s = { ...initialSettings, ...saved.settings };
    if (saved.formulaVersion !== 1) s.adjust = true;
    if (Object.entries(initialSettings).some(([k, v]) => typeof s[k] !== typeof v || (typeof v === 'number' && !Number.isFinite(s[k])))) return null;
    if (s.currentFx <= 0 || s.baseFx <= 0 || s.khr <= 0 || s.insurance < 0 || s.insurance > 50 || !['supplier', 'build'].includes(s.mode)) return null;
    if (saved.items.some(i => !i.id || typeof i.commodity !== 'string' || typeof i.specification !== 'string' || !(i.quantity > 0) || !Number.isFinite(i.quantity) || !Number.isFinite(i.exw) || i.exw < 0 || ['moq', 'aluminum', 'copper', 'fob', 'cif'].some(k => i[k] !== null && (!Number.isFinite(i[k]) || i[k] < 0)))) return null;
    const oldAl = 2947.24 * 6.71205 / 1000;
    const untouchedSamples = saved.items.every(item =>
      (item.id === 'sample-aluminum' && item.exw === 2947.24)
      || (item.id === 'sample-copper' && [14601.76, 97750 / 6.71205, initialItems[1].exw].includes(item.exw)));
    if (saved.fxSourceVersion !== 1) {
      if (s.currentFx === 6.71205) s.currentFx = initialSettings.currentFx;
      if (untouchedSamples && s.baseFx === 6.71205) s.baseFx = initialSettings.baseFx;
      if (untouchedSamples && s.baseAl === oldAl) s.baseAl = initialSettings.baseAl;
      if (untouchedSamples && s.currentAl === oldAl) s.currentAl = initialSettings.currentAl;
    }
    const items = saved.items.map(item => {
      if (item.id !== 'sample-copper' || ![14601.76, 97750 / 6.71205].includes(item.exw)) return item;
      const oldCu = 14601.76 * 6.71205 / 1000;
      if (s.baseCu === oldCu) s.baseCu = 97.75;
      if (s.currentCu === oldCu) s.currentCu = 97.75;
      return { ...item, exw: 97750 / s.baseFx, specification: initialItems[1].specification, note: initialItems[1].note };
    });
    return { items, settings: s, currency: ['CNY', 'USD', 'KHR'].includes(saved.currency) ? saved.currency : 'CNY' };
  } catch { return null; }
}
function Link({ href, children }) { return <a href={href} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={13} /></a>; }
function MetalMarketCard({ metal, benchmark, currency, settings }) {
  const referenceCurrency = benchmark.cnyReference ? 'CNY' : currency;
  const reference = marketReference(benchmark, referenceCurrency, settings);
  return <article className="market-card">
    <div className="market-card-top">
      <span className={`metal-icon ${metal}`}>{metal === 'aluminum' ? 'Al' : 'Cu'}</span>
      <div><h3>{metal === 'aluminum' ? 'Aluminum' : 'Copper'}</h3><p>{metal === 'aluminum' ? 'SMM A00 ingot · China' : 'SMM 1# cathode · China'}</p></div>
      <span className={`data-badge ${!reference.native && benchmark.status === 'fetched' ? 'fetched' : ''}`}>{reference.status}</span>
    </div>
    <div className="market-value"><Price value={reference.value} sourceCurrency={referenceCurrency} defaultCurrency={currency} settings={settings} unit="tonne" label={`${metal} market reference`} />
      <span className="market-price-basis">{reference.native ? 'your reported yuan quote' : currency !== 'USD' ? 'converted from USD' : 'public USD quote'}</span>
    </div>
    <div className="market-card-bottom"><Link href={benchmark.source}>Shanghai Metals Market</Link><span>{reference.native ? 'Reported ' : ''}{date(reference.date)}</span></div>
  </article>;
}
function Field({ label, value, onChange, suffix, min = 0, max, step = 'any', required = true, type = 'number', hint }) {
  return <label className="field"><span>{label}</span><div className="input-wrap"><input aria-label={label} type={type} value={value ?? ''} onChange={e => onChange(type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} min={min} max={max} step={step} required={required} />{suffix && <em>{suffix}</em>}</div>{hint && <small>{hint}</small>}</label>;
}
function Modal({ title, subtitle, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const el = ref.current;
    el.focus();
    const handle = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const nodes = el.querySelectorAll('button, input, select, textarea, a[href]');
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handle);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', handle); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  return <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}><section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="modal-title" className={`modal ${wide ? 'wide' : ''}`}><div className="modal-head"><div><h2 id="modal-title">{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={20} /></button></div>{children}</section></div>;
}

function ItemEditor({ item, onSave, onClose, currency }) {
  const [draft, setDraft] = useState(item ?? { id: `item-${Date.now()}`, commodity: '', specification: '', unit: 'tonne', quantity: 1, moq: 0, aluminum: null, copper: null, exw: 0, fob: null, cif: null, note: '' });
  const set = k => value => setDraft(d => ({ ...d, [k]: value }));
  return <Modal title={item ? 'Edit material' : 'Add a material'} subtitle={`Prices in ${currency === 'CNY' ? 'Chinese yuan (CNY)' : currency} per tonne (1,000 kg). Leave unknown weights and prices blank.`} onClose={onClose} wide><form onSubmit={e => {
    e.preventDefault();
    onSave({ ...draft, commodity: draft.commodity.trim(), specification: draft.specification.trim(), ...Object.fromEntries(['aluminum', 'copper', 'fob', 'cif'].map(k => [k, draft[k] === '' ? null : draft[k]])) });
  }}><div className="form-grid">
    <Field label="Commodity" type="text" value={draft.commodity} onChange={set('commodity')} />
    <Field label="Specification" type="text" value={draft.specification} onChange={set('specification')} />
    <Field label="Quantity" value={draft.quantity} min={0.001} suffix="tonnes" onChange={set('quantity')} />
    <Field label="Minimum order quantity" value={draft.moq} suffix="tonnes" onChange={set('moq')} />
    <Field label="Aluminum content" value={draft.aluminum} max={1000} suffix="kg/tonne" onChange={set('aluminum')} required={false} />
    <Field label="Copper content" value={draft.copper} max={1000} suffix="kg/tonne" onChange={set('copper')} required={false} />
    <Field label="Material / EXW price" value={draft.exw} suffix={`${currency}/tonne`} onChange={set('exw')} />
    <Field label="FOB Shanghai · excl. VAT" value={draft.fob} suffix={`${currency}/tonne`} onChange={set('fob')} required={false} />
    <Field label="CIF Sihanoukville" value={draft.cif} suffix={`${currency}/tonne`} onChange={set('cif')} required={false} />
    <Field label="Note" type="text" value={draft.note} onChange={set('note')} required={false} />
  </div><div className="notice"><CircleHelp size={16} /><span>One tonne = 1,000 kg. Pure-metal samples use 1,000 kg/tonne of their metal and 0 of the other. Verify actual composition and the price/tax basis with your supplier.</span></div><div className="modal-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button className="button primary" type="submit"><Check size={16} />{item ? 'Save changes' : 'Add material'}</button></div></form></Modal>;
}

function Settings({ settings, onSave, onClose, currency }) {
  const [s, setS] = useState(settings);
  const set = k => v => setS(s => ({ ...s, [k]: v }));
  return <Modal title="Quotation settings" subtitle={`Ocean freight is always USD. Origin and destination costs are in ${currency === 'CNY' ? 'Chinese yuan (CNY)' : currency}.`} onClose={onClose} wide><form onSubmit={e => { e.preventDefault(); onSave(s); }}>
    <h3 className="form-heading">Project details</h3><div className="form-grid"><Field label="Project name" type="text" value={s.project} onChange={set('project')} /><Field label="Quotation reference" type="text" value={s.reference} onChange={set('reference')} /></div>
    <h3 className="form-heading">Pricing method</h3><label className="field"><span>Calculation basis</span><select value={s.mode} onChange={e => set('mode')(e.target.value)}><option value="supplier">Supplier quotation — use each item's CIF price</option><option value="build">Build from EXW — allocate logistics by EXW value</option></select></label>
    <p className="muted small">Supplier mode keeps your quoted FOB/CIF prices. Build mode replaces them with EXW plus the costs below. Zero logistics are placeholders, not free shipping.</p>
    <div className="form-grid three"><Field label="China origin / export costs" value={s.origin} suffix={currency} onChange={set('origin')} /><Field label="Ocean freight · whole shipment" value={s.freight} suffix="USD" onChange={set('freight')} hint="Always USD for all containers combined. Converted into the quotation currency in totals." /><Field label="Insurance premium" value={s.insurance} max={50} suffix="%" onChange={set('insurance')} hint="Applied to 110% of CIF in build mode." /></div>
    <h3 className="form-heading">Cambodia landed-cost estimate</h3><div className="form-grid three"><Field label="Customs import duty" value={s.duty} max={100} suffix="%" onChange={set('duty')} /><Field label="Special tax (if applicable)" value={s.specialTax} max={100} suffix="%" onChange={set('specialTax')} /><Field label="Import VAT" value={s.vat} max={100} suffix="%" onChange={set('vat')} /><Field label="Destination / clearance costs" value={s.destination} suffix={currency} onChange={set('destination')} /><Field label="Advance payment" value={s.deposit} max={100} suffix="%" onChange={set('deposit')} /><Field label="Quotation validity" value={s.validity} min={1} max={365} step={1} suffix="days" onChange={set('validity')} /></div>
    <div className="notice amber"><ShieldCheck size={18} /><span>0% duty is an unverified assumption, not a confirmed China–Cambodia tariff. Confirm the HS code, origin documents, exemptions and customs value with your broker. VAT defaults to 10% from Trade.gov.</span></div>
    <div className="modal-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary"><Check size={16} />Apply settings</button></div>
  </form></Modal>;
}

function App() {
  const [saved] = useState(restore);
  const [items, setItems] = useState(saved?.items ?? initialItems);
  const [settings, setSettings] = useState(saved?.settings ?? initialSettings);
  const [market, setMarket] = useState(snapshot);
  const [loading, setLoading] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [tab, setTab] = useState('quotation');
  const [modal, setModal] = useState(null);
  const [query, setQuery] = useState('');
  const [currency, setCurrency] = useState(saved?.currency ?? 'CNY');
  const [toast, setToast] = useState('');
  const [storageError, setStorageError] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const rate = currencyRate(currency, settings);
  const result = calculate(items, settings, rate);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify({ items, settings, currency, formulaVersion: 1, fxSourceVersion: 1 })); setStorageError(false); }
    catch { setStorageError(true); }
  }, [items, settings, currency]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 4500); return () => clearTimeout(timer); }, [toast]);
  async function refresh() {
    setLoading(true); setMarketError('');
    try {
      const response = await fetch('/api/market');
      if (!response.ok) throw new Error('Market service unavailable');
      const data = await response.json();
      if (!data.aluminum || !data.copper || !data.fx) throw new Error('Invalid market response');
      setMarket(data);
      if (['aluminum', 'copper', 'fx'].some(k => data[k].status !== 'fetched')) setMarketError('Some providers could not be reached. Dated snapshots are clearly marked below.');
    } catch { setMarketError('Online data is unavailable. Showing dated reference snapshots; manual inputs still work.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);
  const updateSetting = (k, v) => setSettings(s => ({ ...s, [k]: v }));
  const converted = n => convertAmount(n, rate);
  const totalDisplay = n => (currency === 'CNY' ? '¥' : currency === 'KHR' ? '៛' : '$') + num(converted(n), currency === 'KHR' ? 0 : 2);
  const price = (value, label, options = {}) => <Price value={value} sourceCurrency="USD" defaultCurrency={currency} settings={settings} label={label} {...options} />;
  const visible = result.rows.filter(i => `${i.commodity} ${i.specification}`.toLowerCase().includes(query.toLowerCase()));
  function exportCsv() {
    const blob = new Blob([quoteCsv(result, settings, currency)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = settings.reference.replace(/[^a-z0-9_-]/gi, '_') + '.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setToast('Quotation exported as CSV.');
  }
  const nav = (t) => { setTab(t); setMobileNav(false); };
  const noLogistics = settings.mode === 'build' && (settings.freight === 0 || settings.origin === 0 || settings.insurance === 0);
  const pageTitle = { quotation: 'Material calculator', adjustment: 'Price adjustments', history: 'Price history', sources: 'Market & sources' }[tab];
  const pageDescription = {
    quotation: 'Build a clearer quotation. From raw metal to your destination.',
    adjustment: 'Understand how metal prices and exchange rates change your quote.',
    history: 'Saving real observations from today. Earlier days stay empty.',
    sources: 'Real references. Transparent assumptions. Better decisions.',
  }[tab];
  return <div className="app">
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <a className="brand" href="#" aria-label="SNKRP Electric home" onClick={e => { e.preventDefault(); nav('quotation'); }}><img src="/snkrp-logo.png" alt="S.N.K.R.P Electric — Everything of Electric" width="480" height="439" /></a>
      <div className="workspace"><span className="workspace-icon"><Package size={18} /></span><div><strong>Procurement workspace</strong><small>China · Cambodia</small></div><span className="workspace-badge">CN / KH</span></div>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button className={tab === 'quotation' ? 'active' : ''} onClick={() => nav('quotation')}><Calculator size={19} />Material calculator<span className="nav-count">{items.length}</span></button>
        <button className={tab === 'adjustment' ? 'active' : ''} onClick={() => nav('adjustment')}><SlidersHorizontal size={19} />Price adjustments</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => nav('history')}><History size={19} />Price history</button>
        <button className={tab === 'sources' ? 'active' : ''} onClick={() => nav('sources')}><Globe2 size={19} />Market & sources<ArrowUpRight size={15} className="nav-arrow" /></button>
      </nav>
      <div className="sidebar-guide"><div className="guide-icon"><Ship size={21} /></div><h3>Across borders.<br />Without the guesswork.</h3><p>From your supplier’s factory to Sihanoukville port. Every cost, in one place.</p><button onClick={() => nav('sources')}>Explore the calculation <ArrowRight size={15} /></button><div className="guide-route"><span>CN</span><i /><Ship size={15} /><i /><span>KH</span></div></div>
      <div className="sidebar-bottom"><button onClick={() => setModal({ type: 'settings' })}><Settings2 size={18} />Quotation settings</button><div className="profile"><span>PW</span><div><strong>Procurement workspace</strong><small>Local workspace · no sign-in</small></div><span className="online-dot" /></div></div>
    </aside>
    {mobileNav && <div className="nav-backdrop" onClick={() => setMobileNav(false)} />}
    <div className="main-shell">
      <header className="topbar"><div><button className="icon-button mobile-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation"><Menu size={21} /></button><img className="mobile-logo" src="/snkrp-logo.png" alt="SNKRP Electric" width="480" height="439" /><span className="breadcrumb">Workspace <span>/</span> <strong>{pageTitle}</strong></span></div><div className="topbar-right"><span className="local-status"><span className="online-dot" />{storageError ? 'Storage unavailable' : 'Saved on this device'}</span><span className="topbar-divider" /><button className="icon-button" title="Calculation guide" aria-label="Calculation guide" onClick={() => nav('sources')}><CircleHelp size={19} /></button><span className="avatar">PW</span></div></header>
      <main>
        <section className="page-heading"><div><div className="eyebrow"><span /> CHINA TO CAMBODIA PROCUREMENT</div><h1>{pageTitle}</h1><p>{pageDescription}</p></div>{tab !== 'history' && <div className="heading-actions"><button className="button" onClick={() => setModal({ type: 'settings' })}><Settings2 size={16} />Settings</button><button className="button primary" onClick={exportCsv}><ArrowDownToLine size={16} />Export quotation</button></div>}</section>

        <section className="market-section" aria-label="Market reference prices"><div className="section-overline"><span><span className="online-dot" />MARKET REFERENCE <span className="overline-note">Indicative benchmarks · not supplier offers</span></span><button className="text-button" onClick={refresh} disabled={loading}><RefreshCw size={13} className={loading ? 'spinning' : ''} />{loading ? 'Checking sources…' : 'Refresh prices'}</button></div>
          <div className="market-grid">{['aluminum', 'copper'].map(m => <MetalMarketCard key={m} metal={m} benchmark={{ ...market[m], cnyReference: market[m].cnyReference ?? snapshot[m].cnyReference }} currency={currency} settings={settings} />)}
          <article className="market-card fx-card"><div className="market-card-top"><span className="fx-icon"><ArrowRight size={16} /><ArrowRight size={16} /></span><div><h3>Exchange rate</h3><p>SMM RMB base rate · USD → CNY</p></div><span className={`data-badge ${market.fx.status === 'fetched' ? 'fetched' : ''}`}>{market.fx.status === 'fetched' ? 'Fetched' : 'Snapshot'}</span></div><div className="market-value"><span className="fx-unit">1 USD =</span> {num(market.fx.cny, 4)}<span>CNY</span></div><div className="market-card-bottom"><Link href={sources.fx}>SMM RMB base exchange rate</Link><span>{date(market.fx.date)}</span></div></article></div>
          {marketError && <div className="market-warning" role="status"><CircleHelp size={14} />{marketError}</div>}
        </section>
        <p className="price-toggle-note"><ArrowRightLeft size={13} />Use ↔ beside any price to switch that amount between yuan and USD. Inputs, calculations and export currency stay unchanged.</p>

        {tab === 'quotation' && <>
          <section className="route-card"><div className="route-title"><span className="pale-icon"><Ship size={20} /></span><div><strong>Your trade route</strong><small>Materials: {currency} · ocean freight: USD</small></div></div><div className="route-path"><div className="port"><span className="country-flag china">★</span><div><strong>Shanghai, China</strong><small>Origin · FOB</small></div></div><div className="route-line"><i /><span><Ship size={15} /> Sea freight</span><i /><ArrowRight size={16} /></div><div className="port"><span className="country-flag cambodia">▥</span><div><strong>Sihanoukville, Cambodia</strong><small>Destination · CIF</small></div></div></div><span className="route-chip">CN <ArrowRight size={12} /> KH</span></section>
          <FreightPanel freight={settings.freight} mode={settings.mode} settings={settings} onEdit={() => setModal({ type: 'settings' })} />
          <div className="content-grid"><div className="quote-main">
            <section className="panel materials-panel"><div className="panel-heading"><div className="panel-title"><h2>Material quotation <span>{items.length} items</span></h2><p>{settings.reference} <span>·</span> {settings.project}</p></div><button className="button primary compact" onClick={() => setModal({ type: 'item' })}><Plus size={16} />Add material</button></div>
              <div className="table-toolbar"><div className="table-tabs"><span className="selected">All materials</span><span className="table-unit">Unit: tonne (1,000 kg)</span></div><label className="search"><Search size={15} /><input aria-label="Search materials" placeholder="Search materials…" value={query} onChange={e => setQuery(e.target.value)} /></label></div>
              <div className="table-scroll"><table><thead><tr><th className="number-col">#</th><th className="material-col">MATERIAL / SPECIFICATION</th><th>QUANTITY<small>tonnes</small></th><th>MATERIAL / EXW<small>{currency}/tonne</small></th><th>FOB<small>{currency}/tonne</small></th><th>CIF EST.<small>{currency}/tonne</small></th><th className="subtotal-col">CIF SUBTOTAL<small>{currency}</small></th><th /></tr></thead><tbody>{visible.map((r, index) => <tr key={r.id}><td className="row-number">{String(items.findIndex(i => i.id === r.id) + 1).padStart(2, '0')}</td><td><div className="material-cell"><span className={`metal-icon ${r.commodity.toLowerCase().includes('copper') ? 'copper' : 'aluminum'}`}>{r.commodity.toLowerCase().includes('copper') ? 'Cu' : 'Al'}</span><div><button className="material-name" onClick={() => setModal({ type: 'item', item: r })}>{r.commodity}</button><small>{r.specification}</small>{r.quantity < r.moq && <small className="below-moq">Below MOQ ({num(r.moq, 3)} tonnes)</small>}</div></div></td><td className="quantity-cell">{num(r.quantity, Number.isInteger(r.quantity) ? 0 : 3)}</td><td>{price(r.exwPrice, `${r.commodity} material price`)}</td><td className="muted">{price(r.fobPrice, `${r.commodity} FOB price`)}</td><td>{price(r.cifPrice, `${r.commodity} CIF price`)}</td><td className="subtotal">{r.cifTotal === null ? <span className="incomplete-text">Needs input</span> : price(r.cifTotal, `${r.commodity} subtotal`)}</td><td><div className="row-actions"><button className="icon-button" aria-label={`Edit material ${index + 1}`} onClick={() => setModal({ type: 'item', item: r })}><Pencil size={14} /></button><button className="icon-button delete" aria-label={`Delete material ${index + 1}`} onClick={() => setModal({ type: 'delete', item: r })}><Trash2 size={14} /></button></div></td></tr>)}</tbody></table>
              {!visible.length && <div className="empty-state"><Package size={28} /><h3>{items.length ? 'No matching materials' : 'Your next quotation starts here'}</h3><p>{items.length ? 'Try another commodity or specification.' : 'Add aluminum or copper with a price per tonne.'}</p><button className="button" onClick={() => items.length ? setQuery('') : setModal({ type: 'item' })}>{items.length ? 'Clear search' : 'Add first material'}</button></div>}</div>
              <div className="table-total"><span>{query ? `${visible.length} of ${items.length}` : items.length} materials <i /> {num(result.quantity, Number.isInteger(result.quantity) ? 0 : 3)} tonnes total</span><span>Total CIF est. <strong>{result.complete ? price(result.cif, 'material table CIF total') : 'Incomplete'}</strong></span></div>
              <div className="table-footnote"><CircleHelp size={14} /><span>{settings.mode === 'supplier' ? 'Supplier-quoted prices. Blank FOB prices are unknown, not zero.' : 'Calculated from EXW. Logistics allocated by each material’s EXW value.'} EXW and FOB exclude VAT.</span></div>
            </section>
            {!result.complete && <div className="notice amber"><CircleHelp size={18} /><span>Quotation incomplete. Enter missing CIF prices, or supply all metal weights when adjustment is enabled. Totals below exclude incomplete lines and are not a full quotation.</span></div>}
            {noLogistics && <div className="notice amber"><Ship size={18} /><span>Sample only: prices are per tonne. Origin costs, freight and insurance are not yet provided, so the displayed CIF estimate is not a delivered supplier quote. Add confirmed shipping costs in Settings.</span></div>}
            <section className="panel adjustment-preview"><div className="adjustment-symbol"><SlidersHorizontal size={21} /></div><div><h3>Metal prices move. Your quote can, too.</h3><p>Recalculate using aluminum, copper and exchange-rate changes.</p></div><button className="text-button" onClick={() => nav('adjustment')}>Adjust prices <ArrowRight size={15} /></button></section>
            <section className="panel terms-panel"><div className="section-title"><FileText size={18} /><h3>Sample quotation notes</h3><span className="pill">Aluminum & copper</span></div><div className="terms-grid"><div><small>MATERIAL BASIS</small><p>One sample tonne of aluminum and one of copper</p></div><div><small>UNIT & CURRENCY</small><p><strong>{currency} per tonne</strong> · 1 tonne = 1,000 kg</p></div><div><small>PRICE REFERENCE</small><p>Copper: your reported ¥97,750/tonne. Aluminum: USD snapshot converted to yuan.</p></div><div><small>SHIPPING & TAXES</small><p>Separate assumptions · confirm with your forwarder and broker</p></div></div><p className="terms-disclaimer">Illustrative material prices only, not supplier offers. Confirm tax basis, purity, supplier premium, packing, payment and delivery. Copper’s native-yuan reference is user-reported, not live-fetched. Market refresh does not overwrite entered material prices.</p></section>
          </div>
          <aside className="summary-column"><section className="panel summary-panel"><div className="summary-heading"><span className="pale-icon"><ClipboardList size={19} /></span><h2>Quotation summary</h2></div><div className="currency-switch"><span>Quotation currency</span><label><select value={currency} onChange={e => setCurrency(e.target.value)} aria-label="Quotation currency"><option value="CNY">CNY · Yuan</option><option value="USD">USD</option><option value="KHR">KHR</option></select><ChevronDown size={13} /></label></div>
            {currency !== 'USD' && <p className="summary-hint">Converted from USD at 1 USD = {num(rate, 5)} {currency}. Change the rate in Price adjustments.</p>}
            <div className="summary-lines"><div><span>EXW {settings.adjust ? '(adjusted)' : 'subtotal'}</span><strong>{price(result.exw, 'EXW summary')}</strong></div><div><span>FOB {result.fobComplete ? 'Shanghai' : '(partial)'}</span><strong>{price(result.fob, 'FOB summary')}</strong></div>{!result.fobComplete && <p className="summary-hint">{result.rows.filter(r => r.fobPrice !== null).length} of {items.length} FOB prices provided.</p>}<div className="ocean-freight-summary"><span>Ocean freight</span><strong>{settings.mode === 'supplier' ? 'In quoted CIF' : settings.freight > 0 ? price(settings.freight, 'ocean freight summary', { defaultCurrency: 'USD', usdPrefix: 'US$' }) : 'Not entered'}</strong></div>{settings.mode === 'build' && settings.freight > 0 && currency !== 'USD' && <p className="summary-hint">Included in CIF as {totalDisplay(settings.freight)} at the configured exchange rate.</p>}</div>
            <div className="cif-total"><div>Total CIF Sihanoukville<span>{currency}</span></div><strong>{result.complete ? price(result.cif, 'CIF quotation total') : 'Incomplete'}</strong><small>Cost, insurance & freight · before import taxes</small></div>
            <div className="landed-label"><h3>Estimated landed cost</h3><span>Planning only</span></div><div className="summary-lines taxes"><div><span>Customs duty <em>{settings.duty}%*</em></span><strong>{price(result.duty, 'customs duty')}</strong></div><div><span>Special tax <em>{settings.specialTax}%</em></span><strong>{price(result.specialTax, 'special tax')}</strong></div><div><span>Cambodia VAT <em>{settings.vat}%</em></span><strong>{price(result.vat, 'Cambodia VAT')}</strong></div><div><span>Destination costs</span><strong>{price(settings.destination, 'destination costs')}</strong></div></div><div className="landed-total"><span>Estimated total</span><strong>{result.complete ? price(result.landed, 'landed quotation total') : 'Incomplete'}</strong></div><p className="duty-note">* Duty is unverified. Confirm HS classification and origin eligibility with your customs broker.</p><button className="button summary-settings" onClick={() => setModal({ type: 'settings' })}><Settings2 size={15} />Edit cost assumptions</button></section>
            <section className="payment-card"><span className="pale-icon"><BadgeCheck size={18} /></span><div><small>ADVANCE PAYMENT · {settings.deposit}%</small><strong>{result.complete ? price(result.deposit, 'advance payment') : 'Incomplete'}</strong><p>Based on the CIF quotation total</p></div></section>
            <div className="trust-note"><ShieldCheck size={16} /><span>Transparent calculations.<br />Your quotation stays on this device.</span></div>
            <button className="text-button print-button" onClick={() => window.print()}><Printer size={15} />Print / save as PDF</button>
          </aside></div>
        </>}

        {tab === 'history' && <HistoryPanel settings={settings} currency={currency} refreshKey={market.checkedAt} />}
        {tab === 'adjustment' && <section className="adjustment-layout"><div className="panel adjustment-form"><div className="panel-heading"><div className="panel-title"><h2>Metal & currency adjustment</h2><p>Use the adjustment formula from your quotation.</p></div><label className="toggle"><input type="checkbox" checked={settings.adjust} onChange={e => updateSetting('adjust', e.target.checked)} /><span />{settings.adjust ? 'Enabled' : 'Disabled'}</label></div><div className="adjustment-body"><div className="notice"><CircleHelp size={17} /><span>Online benchmarks are USD/tonne; your contract uses CNY/kg. Confirm the benchmark and VAT basis before applying. Refreshing market data never changes your quote automatically.</span></div>
          <form onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); setSettings(s => ({ ...s, ...Object.fromEntries([...data].map(([k, v]) => [k, Number(v)])) })); setToast('Adjustment inputs saved.'); }} key={`${settings.baseAl}-${settings.currentAl}-${settings.currentCu}-${settings.currentFx}-${settings.khr}`}>
            <div className="adjustment-inputs"><div className="adjustment-input-head"><span>INPUT</span><span>ORIGINAL · BASE</span><span>CURRENT · ORDERING</span></div>{[['Aluminum', 'CNY/kg', 'baseAl', 'currentAl'], ['Copper', 'CNY/kg', 'baseCu', 'currentCu'], ['Exchange rate', 'CNY per USD', 'baseFx', 'currentFx']].map(([name, unit, a, b]) => <div className="adjustment-input-row" key={a}><div><strong>{name}</strong><small>{unit}</small></div>{[a,b].map(k => <input aria-label={`${name} ${k === a ? 'base' : 'current'}`} name={k} key={k} defaultValue={settings[k]} type="number" min={k.includes('Fx') ? 0.000001 : 0} step="any" required />)}</div>)}</div><div className="form-grid"><label className="field"><span>Formula divisor · fixed</span><input aria-label="Formula divisor" value="1.13" readOnly /><small>Both metal adjustments always use 1.13, exactly as specified.</small></label><label className="field"><span>Display exchange rate · KHR per USD</span><input name="khr" defaultValue={settings.khr} type="number" min="0.001" step="any" required /></label></div><button className="button primary" type="submit"><Check size={16} />Save adjustment inputs</button></form>
          <div className="use-benchmarks"><div><h3>Use SMM reference values</h3><p>Aluminum: public USD/tonne headline × SMM RMB rate ÷ 1,000. Copper: your reported CNY 97,750/tonne ÷ 1,000. No extra VAT is added. Verify source dates and the contract tax basis.</p></div><button className="button" onClick={() => {
            const copperCny = market.copper.cnyReference?.value ?? snapshot.copper.cnyReference.value;
            setSettings(s => ({ ...s, currentAl: Number((market.aluminum.value * market.fx.cny / 1000).toFixed(5)), currentCu: copperCny / 1000, currentFx: market.fx.cny, khr: market.fx.khr }));
            setToast('Copied copper from your reported CNY quote; aluminum is still USD-converted. Verify source values before using them.');
          }}><Copy size={15} />Copy reference values</button></div>
          {result.missingWeights && <div className="notice amber"><CircleHelp size={18} /><span>Some materials have unknown metal content. Enter both metal contents in kg/tonne (0 if absent) before enabling adjustment; affected rows will otherwise be incomplete.</span></div>}
        </div></div><div><section className="panel formula-panel"><span className="formula-icon">ƒ</span><h2>The quotation formula</h2><div className="formula">P=(P0+(AL1-AL0)*Wa/R0/1.13+(C1-C0)*Wb/R0/1.13)*R0/R1</div><dl><dt>P0 / P</dt><dd>Original / adjusted USD per tonne (internal basis); displayed in yuan using R1</dd><dt>AL0 / AL1</dt><dd>Base / current aluminum price, CNY/kg</dd><dt>C0 / C1</dt><dd>Base / current copper price, CNY/kg</dd><dt>Wa / Wb</dt><dd>Aluminum / copper content in kg per tonne (pure-metal sample: 1,000 kg)</dd><dt>R0 / R1</dt><dd>Base / current CNY per USD</dd><dt>1.13</dt><dd>Fixed divisor for both metal adjustments</dd></dl><p>Applied to quoted EXW, FOB and CIF in supplier mode. In build mode, the formula adjusts the material price before adding logistics. Original prices remain intact to avoid applying the adjustment twice. The result is converted to the selected display currency.</p></section><div className="adjustment-result"><small>{settings.adjust ? 'ADJUSTED' : 'UNADJUSTED'} CIF TOTAL · {currency}</small><strong>{result.complete ? price(result.cif, 'adjustment CIF total') : 'Incomplete'}</strong><button className="text-button" onClick={() => nav('quotation')}>Back to quotation <ArrowRight size={15} /></button></div></div></section>}

        {tab === 'sources' && <div className="sources-layout"><section className="panel sources-panel"><div className="panel-heading"><div className="panel-title"><h2>A source behind every number</h2><p>Checked during setup on 22 December 2026. Market refresh timestamps are shown below.</p></div><Globe2 size={23} /></div><div className="source-list">{[
          ['Aluminum benchmark', 'Shanghai Metals Market', sources.aluminum, `SMM A00 aluminum ingot. Only the publicly visible headline is read; prices behind sign-in are never accessed. ${market.aluminum.error ?? ''}`, market.aluminum],
          ['Copper benchmark', 'Shanghai Metals Market', sources.copper, `SMM 1# copper cathode. CNY 97,750/tonne was reported by you, not fetched or inferred from USD. The fetched USD headline and its timestamps are separate. ${market.copper.error ?? ''}`, market.copper],
          ['USD / CNY exchange rate', 'SMM RMB Base Exchange Rate', sources.fx, `Uses SMM’s public USD/CNY headline, not an unrelated FX provider. Setup reference: 1 USD = 6.6944 CNY. KHR is a separate editable dated reference, not an SMM quote. ${market.fx.error ?? ''}`, market.fx],
          ['Cambodia import taxes', 'International Trade Administration', sources.tariffs, 'The guide (published 13 Nov 2025) states a standard 10% import VAT. Duty depends on classification, preferences and exemptions; 0% in this calculator is an unverified placeholder.'],
          ['Tariff & origin verification', 'Cambodia General Department of Customs and Excise', sources.customs, 'Confirm the applicable 8-digit AHTN/HS code, preferential origin requirements, customs value and any exemptions with GDCE or your licensed broker. No China-origin preference is assumed automatically.'],
          ['Delivery responsibilities', 'International Chamber of Commerce', sources.incoterms, 'EXW is factory availability; FOB is on board at the origin port; CIF includes freight and cargo insurance to the named port. CIF is not duty-paid delivery.'],
          ['Ocean freight — Shanghai → Sihanoukville', freightReference.publisher, freightReference.source, 'Public OOCL listing via Singapore: USD 695 for 20GP and USD 1,300 for 40GP / 40HQ per container. Listed transit: 14 days. Effective 19 Dec 2026; expires 16 Jan 2027. The freight panel refreshes the visible prices, dates and CNY surcharge table. DOC, MDF, TLX and AWF appear as merged values with an unspecified billing basis. Availability and all-in charges require agent confirmation. Not applied automatically.'],
        ].map(([title, publisher, href, description, status], i) => <article className="source-item" key={title}><span className="source-number">0{i + 1}</span><div><div className="source-item-title"><h3>{title}</h3>{status && <span className="data-badge">{status.status === 'fetched' ? 'Fetched' : 'Dated snapshot'}</span>}</div><Link href={href}>{publisher}</Link><p>{description}</p>{status && <small>Price date: {date(status.date)}{status.fetchedAt ? ` · Retrieved: ${new Date(status.fetchedAt).toLocaleString()}` : ' · No successful refresh this session'}</small>}</div></article>)}</div></section><div><section className="panel source-explainer"><ShieldCheck size={24} /><h2>What is—and isn’t—live</h2><p>Market cards show a fetched public reference or an explicitly dated fallback snapshot. Data is cached for 15 minutes to avoid overloading providers.</p><p>The two material samples use 22 Dec 2026 aluminum and copper headline prices per tonne. Yuan values use the configured CNY/USD rate. Each sample models 1,000 kg of its metal per tonne; verify actual composition and tax basis with your supplier.</p><p>Supplier premiums, origin charges, freight, insurance, clearance fees and taxes need your own confirmed inputs. The sample material price is not a verified EXW or delivered quote.</p><div className="notice amber"><CircleHelp size={17} /><span>SMM restricts reuse of its data. Obtain the appropriate permission or licensed API agreement before commercial publication or redistribution. This app does not bypass sign-in or paid access.</span></div></section><section className="panel source-explainer"><Calculator size={23} /><h2>How landed cost is estimated</h2><ol><li>Duty = CIF × duty rate</li><li>Special tax = (CIF + duty) × special-tax rate</li><li>VAT = (CIF + duty + special tax) × VAT rate</li><li>Total = CIF + taxes + destination costs</li></ol><p>Planning model only. Customs may use a different assessable value, official exchange rate, exemption or tax treatment. Logistics are allocated by material value, not weight or container utilization.</p></section><section className="panel source-explainer"><FileText size={23} /><h2>Two simple material samples</h2><p><strong>Aluminum / tonne</strong> and <strong>Copper / tonne</strong> replace the cable samples. Quantity defaults to one tonne each. Edit the per-tonne price and quantity to try your own calculation. Older cable quotations remain untouched in a separate browser-storage entry.</p></section></div></div>}
        <footer className="page-footer"><span><span className="footer-brand">SNKRP Electric</span> Everything of Electric</span><span>China <ArrowRight size={12} /> Cambodia <i /> All prices are estimates, not a binding offer.</span></footer>
      </main>
    </div>
    {modal?.type === 'item' && <ItemEditor currency={currency} item={modal.item ? displayFields(modal.item, itemMoneyFields, rate) : undefined} onClose={() => setModal(null)} onSave={draft => { const item = storeFields(draft, itemMoneyFields, rate, modal.item); setItems(all => all.some(i => i.id === item.id) ? all.map(i => i.id === item.id ? item : i) : [...all, item]); setModal(null); setToast('Material saved. Quotation recalculated.'); }} />}
    {modal?.type === 'settings' && <Settings currency={currency} settings={displayFields(settings, costMoneyFields, rate)} onClose={() => setModal(null)} onSave={s => { setSettings(storeFields(s, costMoneyFields, rate, settings)); setModal(null); setToast('Quotation settings updated.'); }} />}
    {modal?.type === 'delete' && <Modal title="Remove this material?" subtitle={modal.item.specification} onClose={() => setModal(null)}><p className="delete-description">This removes the line from your quotation and recalculates the total.</p><div className="modal-actions"><button className="button" onClick={() => setModal(null)}>Keep material</button><button className="button danger" onClick={() => { setItems(all => all.filter(i => i.id !== modal.item.id)); setModal(null); setToast('Material removed.'); }}><Trash2 size={15} />Remove material</button></div></Modal>}
    {toast && <div className="toast" role="status"><Check size={17} />{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={15} /></button></div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
