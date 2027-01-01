/**
 * Cloudflare Worker: NetEase Cloud Music CORS Proxy for 3D Dice Space
 * Deploy via `npx wrangler deploy` or paste into Cloudflare Workers Dashboard.
 */
const ALLOWED_ORIGINS = [
  'https://w1299493167-byte.github.io',
  'http://127.0.0.1',
  'http://localhost'
];

const DEFAULT_NCM_UPSTREAM = 'https://netease-cloud-music-api-beta-lyart.vercel.app';

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.some((o) => origin && origin.startsWith(o)) ? origin : '*';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-NCM-Cookie, X-NCM-Upstream',
    'Access-Control-Max-Age': '86400'
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '*';
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const upstreamBase = (request.headers.get('X-NCM-Upstream') || env.NCM_UPSTREAM || DEFAULT_NCM_UPSTREAM).replace(/\/$/, '');

    // Optional audio stream proxy to bypass hotlink/CORS on playback
    if (url.pathname === '/proxy') {
      const target = url.searchParams.get('url');
      if (!target || !/^https?:\/\//i.test(target)) {
        return new Response(JSON.stringify({ error: 'Invalid target url' }), {
          status: 400,
          headers: { ...cors, 'Content-Type': 'application/json' }
        });
      }
      const upstreamRes = await fetch(target, {
        headers: {
          'Referer': 'https://music.163.com/',
          'User-Agent': 'Mozilla/5.0'
        }
      });
      const headers = new Headers(upstreamRes.headers);
      Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
      return new Response(upstreamRes.body, { status: upstreamRes.status, headers });
    }

    // Forward NetEase API endpoints (/login/qr/key, /login/qr/create, /login/qr/check, /user/playlist, /playlist/track/all, /search, /song/url/v1, /lyric)
    const targetUrl = new URL(upstreamBase + url.pathname + url.search);
    const ncmCookie = request.headers.get('X-NCM-Cookie') || '';
    if (ncmCookie && !targetUrl.searchParams.has('cookie')) {
      targetUrl.searchParams.set('cookie', ncmCookie);
    }

    try {
      const res = await fetch(targetUrl.toString(), {
        method: request.method,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0'
        }
      });
      const body = await res.text();
      return new Response(body, {
        status: res.status,
        headers: {
          ...cors,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store'
        }
      });
    } catch (err) {
      return new Response(JSON.stringify({ code: 500, message: String(err) }), {
        status: 502,
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    }
  }
};
