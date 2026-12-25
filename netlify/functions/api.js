import { collectPrices, netlifyHistory } from '../../server/netlify-history.js';
import { getMarket } from '../../server/market.js';
import { getFreightListing } from '../../server/freight.js';

export const config = { path: '/api/*' };

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export default async function api(request) {
  const route = `${request.method} ${new URL(request.url).pathname}`;
  if (route === 'GET /api/health') return json({ ok: true });
  try {
    if (route === 'GET /api/history') return json(await netlifyHistory().read());
    if (route === 'POST /api/history/collect') return json(await collectPrices(netlifyHistory()));
    if (route === 'GET /api/market' || route === 'GET /api/freight') {
      const market = route === 'GET /api/market';
      const data = await (market ? getMarket() : getFreightListing());
      try {
        const history = netlifyHistory();
        if (market) await history.saveMarket(data);
        else await history.saveFreight(data);
      } catch (error) {
        console.error('Could not record price observations', error);
      }
      return json(data);
    }
    return json({ error: 'Not found' }, 404);
  } catch (error) {
    console.error(route, error);
    return json({ error: 'Price service unavailable. Please try again later.' }, 503);
  }
}
