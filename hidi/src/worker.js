// hidi.mirlanium.com Worker.
// Everything is served from the static files in ./public, except /media/*:
// if an R2 bucket is bound as MEDIA (see wrangler.jsonc), media comes from R2
// (with byte-range support for seeking); otherwise from ./public/media as before.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (env.MEDIA && url.pathname.startsWith('/media/') && ['GET', 'HEAD'].includes(request.method)) {
      const res = await fromR2(request, env.MEDIA, decodeURIComponent(url.pathname.slice(1)));
      if (res) return res;
    }
    return env.ASSETS.fetch(request);
  },
};

async function fromR2(request, bucket, key) {
  if (request.method === 'HEAD') {
    const head = await bucket.head(key);
    if (!head) return null;
    const h = baseHeaders(head, key);
    h.set('content-length', String(head.size));
    return new Response(null, { headers: h });
  }

  const obj = await bucket.get(key, { range: request.headers, onlyIf: request.headers });
  if (!obj) return null;                                   // not in R2 → fall back to static files
  const h = baseHeaders(obj, key);
  if (!('body' in obj)) return new Response(null, { status: 304, headers: h });

  const r = obj.range;
  if (request.headers.has('range') && r) {
    const isSuffix = r.suffix !== undefined;
    const start = isSuffix ? obj.size - r.suffix : (r.offset ?? 0);
    const end = isSuffix ? obj.size - 1 : start + (r.length ?? obj.size - start) - 1;
    h.set('content-range', `bytes ${start}-${end}/${obj.size}`);
    h.set('content-length', String(end - start + 1));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('content-length', String(obj.size));
  return new Response(obj.body, { headers: h });
}

function baseHeaders(obj, key) {
  const h = new Headers();
  obj.writeHttpMetadata(h);
  if (!h.has('content-type')) h.set('content-type', guessType(key));
  h.set('etag', obj.httpEtag);
  h.set('accept-ranges', 'bytes');
  // manifest changes often; video files are immutable once uploaded
  h.set('cache-control', key.endsWith('.json') ? 'no-cache' : 'public, max-age=604800');
  h.set('x-robots-tag', 'noindex, nofollow');               // remove at launch, with public/_headers
  return h;
}

function guessType(key) {
  const ext = key.split('.').pop().toLowerCase();
  return { mp4: 'video/mp4', webm: 'video/webm', json: 'application/json', webp: 'image/webp',
           jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' }[ext] || 'application/octet-stream';
}
