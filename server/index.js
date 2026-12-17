import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { migrate } from './db.js';
import { apiRouter } from './api.js';
import { compressedStatic } from './compress.js';
import { initRooms, activeRoomOf, listRooms, restoreGames, onlineCount } from './rooms.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = express();
const server = http.createServer(app);
// the game state goes out on every move: let socket.io compress big messages (threshold 1 KB by default)
const io = new Server(server, { cors: { origin: false }, perMessageDeflate: { threshold: 1024 } });

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self' ws: wss:",
    "frame-ancestors 'self'",
  ].join('; '));
  next();
});
app.use('/api', apiRouter({ activeRoomOf, listRooms, onlineCount }));
app.use('/shared', compressedStatic(path.join(root, 'shared')), express.static(path.join(root, 'shared'), { maxAge: 0 }));
// fonts never change between visits (re-run tools/fonts/fetch-fonts.mjs only when the font list changes)
app.use('/fonts', express.static(path.join(root, 'public/fonts'), { maxAge: '30d' }));
app.use('/img/cards', express.static(path.join(root, 'public/img/cards'), {
  setHeaders(res) {
    const version = res.req.query.v;
    if (typeof version === 'string' && /^\d+$/.test(version)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  },
}));
app.use(compressedStatic(path.join(root, 'public')), express.static(path.join(root, 'public'), { maxAge: 0 }));
app.get('/health', (req, res) => res.json({ ok: true }));

const PORT = +(process.env.PORT || 3000);
await migrate();
initRooms(io);
await restoreGames().catch((e) => console.error('restore', e));
server.listen(PORT, () => console.log(`Чернокнижная Заварушка: http://localhost:${PORT}`));
