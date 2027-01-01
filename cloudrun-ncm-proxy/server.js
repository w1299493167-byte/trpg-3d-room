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

  let cachedBuvid = '';
  let cachedBuvidAt = 0;
  async function getBiliBuvid() {
    if (cachedBuvid && Date.now() - cachedBuvidAt < 30 * 60 * 1000) return cachedBuvid;
    const r = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const d = await r.json();
    cachedBuvid = d?.data?.b_3 || '';
    cachedBuvidAt = Date.now();
    return cachedBuvid;
  }

  function cleanHtmlText(s) {
    return String(s || '')
      .replace(/<[^>]+>/g, '')
      .replace(/\\u0026/g, '&')
      .replace(/\\&/g, '&')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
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
      const songs = (parsed?.abslist || []).map((item) => {
        const rid = String(item.MUSICRID || '').replace(/^MUSIC_/, '');
        return {
          id: rid,
          name: cleanHtmlText(item.SONGNAME || item.NAME),
          artist: cleanHtmlText(item.ARTIST),
          album: cleanHtmlText(item.ALBUM)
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

  // Bilibili audio search (free full-length songs, covers, live, BGM)
  if (reqUrl.pathname === '/bili/search') {
    const q = (reqUrl.searchParams.get('q') || '热门歌曲 完整版').trim();
    const limit = Math.min(20, Math.max(1, Number(reqUrl.searchParams.get('limit') || 18)));
    try {
      const buvid = await getBiliBuvid();
      const sUrl = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(q)}&page=1`;
      const r = await fetch(sUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Referer: 'https://www.bilibili.com/',
          Cookie: buvid ? `buvid3=${buvid};` : ''
        }
      });
      const d = await r.json();
      const list = Array.isArray(d?.data?.result) ? d.data.result : [];
      const songs = list.slice(0, limit).map((item) => ({
        id: item.bvid || '',
        name: cleanHtmlText(item.title),
        artist: `${cleanHtmlText(item.author || 'B站UP主')}${item.duration ? ` · ${item.duration}` : ''}`,
        duration: item.duration || ''
      })).filter((s) => s.id && s.name);
      writeJson(res, 200, { songs }, cors);
    } catch (err) {
      writeJson(res, 502, { code: 502, message: String(err) }, cors);
    }
    return;
  }

  // Bilibili audio stream URL resolver (returns best audio-only DASH stream)
  if (reqUrl.pathname === '/bili/url') {
    const bvid = String(reqUrl.searchParams.get('bvid') || '').trim();
    if (!bvid) {
      writeJson(res, 400, { error: 'Missing bvid' }, cors);
      return;
    }
    try {
      const pageRes = await fetch(`https://api.bilibili.com/x/player/pagelist?bvid=${encodeURIComponent(bvid)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' }
      });
      const pageData = await pageRes.json();
      const cid = pageData?.data?.[0]?.cid;
      if (!cid) {
        writeJson(res, 404, { error: 'No cid found' }, cors);
        return;
      }
      const playRes = await fetch(`https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&fnval=16&fourk=0`, {
        headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' }
      });
      const playData = await playRes.json();
      const audios = playData?.data?.dash?.audio || [];
      let audioUrl = '';
      if (audios.length > 0) {
        const sorted = [...audios].sort((a, b) => (b.bandwidth || 0) - (a.bandwidth || 0));
        audioUrl = sorted[0]?.baseUrl || sorted[0]?.base_url || '';
      }
      if (!audioUrl) {
        audioUrl = playData?.data?.durl?.[0]?.url || '';
      }
      if (!audioUrl) {
        writeJson(res, 404, { error: 'No audio stream found' }, cors);
        return;
      }
      writeJson(res, 200, { url: audioUrl }, cors);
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
      const isBili = /bilivideo\.com|bilibili\.com|akamaized\.net/i.test(target);
      const isKuwo = /kuwo\.cn/i.test(target);
      const fetchHeaders = {
        Referer: isBili ? 'https://www.bilibili.com/' : (isKuwo ? 'https://www.kuwo.cn/' : 'https://music.163.com/'),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      };
      if (isBili) fetchHeaders.Origin = 'https://www.bilibili.com';
      if (req.headers.range) {
        fetchHeaders.Range = req.headers.range;
      }
      const upstreamRes = await fetch(target, { headers: fetchHeaders });
      const outHeaders = { ...cors };
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control']) {
        const val = upstreamRes.headers.get(h);
        if (val) outHeaders[h] = val;
      }
      if (isBili && (!outHeaders['content-type'] || /octet-stream/i.test(outHeaders['content-type']))) {
        outHeaders['content-type'] = 'audio/mp4';
      }
      if (!outHeaders['accept-ranges']) outHeaders['accept-ranges'] = 'bytes';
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
