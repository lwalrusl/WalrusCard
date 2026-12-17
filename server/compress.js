// Text files (js, css, svg, html, json) are sent compressed: brotli or gzip, ~4–6× smaller on a phone's
// mobile connection. Compressed once per file version and kept in memory; no extra npm package needed.
// Everything else (and clients without br/gzip) falls through to express.static.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const TEXT = /\.(js|mjs|css|svg|html|json|webmanifest|txt)$/i;
const MIN = 1024; // tiny files are not worth it
const cache = new Map(); // file|enc -> { mtime, size, body, etag }

function pack(raw, enc) {
  return enc === 'br'
    ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 10, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
    : zlib.gzipSync(raw, { level: 9 });
}

export function compressedStatic(dir) {
  const base = path.resolve(dir);
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let rel;
    try { rel = decodeURIComponent(req.path); } catch { return next(); }
    if (rel.endsWith('/')) rel += 'index.html';
    if (!TEXT.test(rel)) return next();
    const ae = String(req.headers['accept-encoding'] || '');
    const enc = /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : null;
    if (!enc) return next();
    const file = path.join(base, rel);
    if (!file.startsWith(base + path.sep)) return next();
    fs.stat(file, (err, st) => {
      if (err || !st.isFile() || st.size < MIN) return next();
      const key = file + '|' + enc;
      let c = cache.get(key);
      if (!c || c.mtime !== st.mtimeMs || c.size !== st.size) {
        let raw;
        try { raw = fs.readFileSync(file); } catch { return next(); }
        c = { mtime: st.mtimeMs, size: st.size, body: pack(raw, enc), etag: `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}-${enc}"` };
        cache.set(key, c);
      }
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('ETag', c.etag);
      res.setHeader('Cache-Control', 'public, max-age=0'); // no hashed file names yet: always revalidate (cheap 304)
      res.setHeader('Last-Modified', st.mtime.toUTCString());
      if (req.headers['if-none-match'] === c.etag) { res.statusCode = 304; return res.end(); }
      res.type(path.extname(file));
      res.setHeader('Content-Encoding', enc);
      res.setHeader('Content-Length', c.body.length);
      res.end(req.method === 'HEAD' ? undefined : c.body);
    });
  };
}
