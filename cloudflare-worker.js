const OK = ['api.airplanes.live','api.adsb.lol','opendata.adsb.fi','api.adsb.one','opensky-network.org','api.adsbdb.com','gtfs.transmilenio.gov.co'];
export default {
  async fetch(req) {
    const q = new URL(req.url).searchParams;
    const H = {'Access-Control-Allow-Origin':'*','Content-Type':'application/json','Cache-Control':'no-store'};
    const out = (o, s=200) => new Response(JSON.stringify(o), {status:s, headers:H});
    const get = async url => { const r = await fetch(url, {headers:{'User-Agent':'Mozilla/5.0 radar-raul','Accept':'application/json'}}); if (!r.ok) throw new Error('HTTP '+r.status); return r.json(); };
    try {
      const u = q.get('u');
      if (u) {
        if (!OK.includes(new URL(u).hostname)) return out({error:'no permitido'}, 403);
        const r = await fetch(u, {headers:{'User-Agent':'Mozilla/5.0 radar-raul'}, cf:{cacheTtl:10, cacheEverything:true}});
        return new Response(r.body, {status:r.status, headers:{'Access-Control-Allow-Origin':'*','Content-Type':r.headers.get('Content-Type')||'application/octet-stream','Cache-Control':'no-store'}});
      }
      if (q.get('ruta')) return out(await get('https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(q.get('ruta'))));
      const la = (+q.get('lat')).toFixed(4), lo = (+q.get('lon')).toFixed(4), nm = Math.max(5, Math.min(250, +q.get('nm') || 43));
      const src = [['airplanes.live',`https://api.airplanes.live/v2/point/${la}/${lo}/${nm}`],['adsb.lol',`https://api.adsb.lol/v2/point/${la}/${lo}/${nm}`],['adsb.fi',`https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/${nm}`],['adsb.one',`https://api.adsb.one/v2/point/${la}/${lo}/${nm}`]];
      const res = await Promise.allSettled(src.map(s => get(s[1])));
      const m = {}, fuentes = [], errores = [];
      res.forEach((r, i) => {
        if (r.status !== 'fulfilled') { errores.push(src[i][0] + ': ' + r.reason.message); return; }
        const L = r.value.ac || r.value.aircraft || []; fuentes.push(src[i][0] + ' ' + L.length);
        for (const a of L) { if (a.lat == null || !a.hex) continue; const h = a.hex.toLowerCase().replace('~',''); const s = a.seen_pos ?? a.seen ?? 0;
          if (!m[h] || s < m[h].seen_pos) m[h] = {...m[h], ...a, hex:h, seen_pos:s, flight:a.flight || m[h]?.flight, r:a.r || m[h]?.r, t:a.t || m[h]?.t}; }
      });
      return out({now:Date.now(), ac:Object.values(m), fuentes, errores});
    } catch (e) { return out({error:String(e)}, 502); }
  }
};
