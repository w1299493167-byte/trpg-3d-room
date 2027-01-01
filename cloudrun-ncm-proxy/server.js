const http = require('node:http');
const { Readable } = require('node:stream');
const vm = require('node:vm');

const ALLOWED_ORIGINS = [
  'https://w1299493167-byte.github.io',
  'http://127.0.0.1',
  'http://localhost'
];

const DEFAULT_NCM_UPSTREAM = 'https://netease-cloud-music-api-beta-lyart.vercel.app';
const PORT = Number(process.env.PORT || 8080);

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.some((o) => origin && origin.startsWith(o)) ? origin : '*';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-NCM-Cookie, X-NCM-Upstream, Range',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
    'Access-Control-Max-Age': '86400'
  };
}

function writeJson(res, status, data, cors) {
  res.writeHead(status, {
    ...cors,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '*';
  const cors = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname === '/' || reqUrl.pathname === '/healthz') {
    writeJson(res, 200, { ok: true, service: 'trpg-3d-ncm-proxy' }, cors);
    return;
  }

  // Kuwo free search (unlocks VIP songs)
  if (reqUrl.pathname === '/kuwo/search') {
    const q = (reqUrl.searchParams.get('q') || '').trim();
    const limit = Math.min(30, Math.max(1, Number(reqUrl.searchParams.get('limit') || 18)));
    if (!q) {
      writeJson(res, 200, { songs: [] }, cors);
      return;
    }
    try {
      const kwUrl = `https://search.kuwo.cn/r.s?all=${encodeURIComponent(q)}&ft=music&client=kt&cluster=0&pn=0&rn=${limit}&rformat=json&encoding=utf8`;
      const r = await fetch(kwUrl, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.kuwo.cn/' } });
      const rawText = await r.text();
      const parsed = vm.runInNewContext(`(${rawText})`, {}, { timeout: 250 });
      const cleanStr = (s) => String(s || '').replace(/\\u0026/g, '&').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
      const songs = (parsed?.abslist || []).map((item) => {
        const rid = String(item.MUSICRID || '').replace(/^MUSIC_/, '');
        return {
          id: rid,
          name: cleanStr(item.SONGNAME || item.NAME),
          artist: cleanStr(item.ARTIST),
          album: cleanStr(item.ALBUM)
        };
      }).filter((s) => s.id && s.name);
      writeJson(res, 200, { songs }, cors);
    } catch (err) {
      writeJson(res, 502, { code: 502, message: String(err) }, cors);
    }
    return;
  }

  // Kuwo free direct MP3 URL resolver
  if (reqUrl.pathname === '/kuwo/url') {
    const rid = String(reqUrl.searchParams.get('rid') || '').replace(/^MUSIC_/, '').trim();
    if (!rid) {
      writeJson(res, 400, { error: 'Missing rid' }, cors);
      return;
    }
    try {
      const u = `http://antiserver.kuwo.cn/anti.s?type=convert_url&rid=${encodeURIComponent(rid)}&format=mp3&response=url`;
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const playUrl = (await r.text()).trim();
      if (!/^https?:\/\//i.test(playUrl)) {
        writeJson(res, 404, { error: 'No playable URL' }, cors);
        return;
      }
      writeJson(res, 200, { url: playUrl.replace(/^http:\/\//i, 'https://') }, cors);
    } catch (err) {
      writeJson(res, 502, { code: 502, message: String(err) }, cors);
    }
    return;
  }

  const upstreamBase = (
    req.headers['x-ncm-upstream'] ||
    process.env.NCM_UPSTREAM ||
    DEFAULT_NCM_UPSTREAM
  ).replace(/\/$/, '');

  // Audio stream proxy to bypass hotlink/CORS on playback
  if (reqUrl.pathname === '/proxy') {
    const target = reqUrl.searchParams.get('url');
    if (!target || !/^https?:\/\//i.test(target)) {
      writeJson(res, 400, { error: 'Invalid target url' }, cors);
      return;
    }
    try {
      const fetchHeaders = {
        Referer: 'https://music.163.com/',
        'User-Agent': 'Mozilla/5.0'
      };
      if (req.headers.range) {
        fetchHeaders.Range = req.headers.range;
      }
      const upstreamRes = await fetch(target, { headers: fetchHeaders });
      const outHeaders = { ...cors };
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control']) {
        const val = upstreamRes.headers.get(h);
        if (val) outHeaders[h] = val;
      }
      res.writeHead(upstreamRes.status, outHeaders);
      if (upstreamRes.body) {
        Readable.fromWeb(upstreamRes.body).pipe(res);
      } else {
        res.end();
      }
    } catch (err) {
      writeJson(res, 502, { code: 502, message: String(err) }, cors);
    }
    return;
  }

  // Forward NetEase API endpoints
  const targetUrl = new URL(upstreamBase + reqUrl.pathname + reqUrl.search);
  if ((reqUrl.pathname.startsWith('/login/qr') || reqUrl.pathname === '/login/status') && !targetUrl.searchParams.has('timestamp')) {
    targetUrl.searchParams.set('timestamp', String(Date.now()));
  }

  const rawNcmCookie = String(req.headers['x-ncm-cookie'] || '').trim();
  let cleanCookie = '';
  if (rawNcmCookie) {
    cleanCookie = rawNcmCookie
      .split(/,(?=[^;]+=[^;]+)/)
      .map((part) => part.split(';')[0].trim())
      .filter((kv) => kv && !/^(Max-Age|Expires|Path|Domain|SameSite|HTTPOnly|Secure)=?/i.test(kv))
      .join('; ');
    if (cleanCookie && !targetUrl.searchParams.has('cookie')) {
      targetUrl.searchParams.set('cookie', cleanCookie);
    }
  }

  try {
    const reqHeaders = {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0'
    };
    if (cleanCookie) {
      reqHeaders.Cookie = cleanCookie;
    }
    const upstreamRes = await fetch(targetUrl.toString(), {
      method: req.method,
      headers: reqHeaders
    });
    const body = await upstreamRes.text();
    res.writeHead(upstreamRes.status, {
      ...cors,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(body);
  } catch (err) {
    writeJson(res, 502, { code: 502, message: String(err) }, cors);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`trpg-3d-ncm-proxy listening on port ${PORT}`);
});
