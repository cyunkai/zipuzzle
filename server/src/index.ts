import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { adminRouter } from './routes/admin.js';
import { gameRouter } from './routes/game.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

// Load .env from repo root if present
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const PORT = Number(process.env.PORT || 3001);
const RAW_BASE_PATH = (process.env.BASE_PATH || '').trim().replace(/\/+$/, '');
const BASE_PATH =
  RAW_BASE_PATH && !RAW_BASE_PATH.startsWith('/') ? `/${RAW_BASE_PATH}` : RAW_BASE_PATH;

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Mount API routes under BASE_PATH (or root)
const apiPrefix = `${BASE_PATH}/api`;
app.get(`${apiPrefix}/health`, (_req, res) => {
  res.json({ ok: true, basePath: BASE_PATH || '/' });
});
app.use(`${apiPrefix}/admin`, adminRouter);
app.use(apiPrefix, gameRouter);

// Serve built frontend static files in production with reliable BASE_PATH support
const clientDistDir = path.join(ROOT_DIR, 'client', 'dist');
const indexHtmlPath = path.join(clientDistDir, 'index.html');

if (fs.existsSync(indexHtmlPath)) {
  const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  const assetPrefix = BASE_PATH ? `${BASE_PATH}/` : '/';
  const injectedHtml = rawHtml
    .replace(/(src|href)="\.\/(assets\/[^"]+)"/g, `$1="${assetPrefix}$2"`)
    .replace(
      '</head>',
      `  <script>window.__ZIPUZZLE_BASE_PATH__ = ${JSON.stringify(BASE_PATH)};</script>\n  </head>`
    );

  // Redirect /zipuzzle -> /zipuzzle/ (preserving query string such as ?user=student1)
  if (BASE_PATH) {
    app.get(BASE_PATH, (req, res, next) => {
      if (req.originalUrl.startsWith(`${BASE_PATH}/`)) {
        next();
        return;
      }
      const qs = req.originalUrl.includes('?')
        ? req.originalUrl.slice(req.originalUrl.indexOf('?'))
        : '';
      res.redirect(302, `${BASE_PATH}/${qs}`);
    });
  }

  // Serve static assets (index: false so HTML routes always use injectedHtml)
  app.use(BASE_PATH || '/', express.static(clientDistDir, { index: false }));

  // SPA fallback for /, /admin, /zipuzzle/, /zipuzzle/admin, etc.
  const spaHandler: express.RequestHandler = (_req, res) => {
    res.type('html').send(injectedHtml);
  };
  app.get(`${BASE_PATH}/`, spaHandler);
  app.get(`${BASE_PATH}/*`, spaHandler);
}

app.listen(PORT, () => {
  console.log(`ZiPuzzle server listening on http://localhost:${PORT}${BASE_PATH || '/'}`);
  console.log(`API mounted at ${apiPrefix}`);
});
