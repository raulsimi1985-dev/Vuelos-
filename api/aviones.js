// Servidor propio (Vercel): pide los aviones a varias fuentes y los entrega a la app sin bloqueos.
// Uso: /api/aviones?lat=4.70&lon=-74.14&nm=43   ó   /api/aviones?ruta=AVA123
async function getJSON(url, ms = 6000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'radar-aviones-raul/1.0', 'Accept': 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};
  try {
    if (q.ruta) {
      const j = await getJSON('https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(String(q.ruta).slice(0, 10)));
      return res.status(200).json(j);
    }
    const lat = Number(q.lat), lon = Number(q.lon);
    const nm = Math.max(5, Math.min(250, Math.round(Number(q.nm) || 43)));
    if (!isFinite(lat) || !isFinite(lon)) return res.status(400).json({ error: 'falta lat/lon' });
    const la = lat.toFixed(4), lo = lon.toFixed(4);
    const srcs = [
      ['airplanes.live', `https://api.airplanes.live/v2/point/${la}/${lo}/${nm}`],
      ['adsb.lol', `https://api.adsb.lol/v2/point/${la}/${lo}/${nm}`],
      ['adsb.fi', `https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/${nm}`],
      ['adsb.one', `https://api.adsb.one/v2/point/${la}/${lo}/${nm}`],
    ];
    const out = await Promise.allSettled(srcs.map(([n, u]) => getJSON(u).then(j => ({ n, j }))));
    const merged = {}, used = [], errs = [];
    const now = Date.now();
    out.forEach((r, i) => {
      if (r.status !== 'fulfilled') { errs.push(srcs[i][0] + ': ' + (r.reason && r.reason.message || 'falló')); return; }
      const { n, j } = r.value;
      const list = j.ac || j.aircraft || [];
      const jnow = typeof j.now === 'number' ? (j.now > 1e12 ? j.now : j.now * 1000) : now;
      if (list.length) used.push(n);
      for (const a of list) {
        if (a.lat == null || !a.hex) continue;
        const h = String(a.hex).toLowerCase().replace(/^~/, '');
        const ts = jnow - ((a.seen_pos ?? a.seen ?? 0) * 1000);
        const m = merged[h];
        if (!m || ts > m._ts) merged[h] = Object.assign({}, m || {}, a, { hex: h, _ts: ts,
          flight: a.flight || (m && m.flight), r: a.r || (m && m.r), t: a.t || (m && m.t) });
      }
    });
    const ac = Object.values(merged).map(a => { a.seen_pos = Math.max(0, (now - a._ts) / 1000); delete a._ts; return a; });
    res.status(200).json({ now, ac, fuentes: used, errores: errs });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
};
