const http = require('node:http');
const { Readable } = require('node:stream');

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
