import 'dotenv/config';
import { createServer } from 'node:http';
import { handleAnalyse, handleConfig, respond } from './http.js';
const port = Number(process.env.API_PORT || 3001);
createServer((req, res) => {
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  if (pathname === '/api/analyse') void handleAnalyse(req, res);
  else if (pathname === '/api/config') handleConfig(req, res);
  else respond(res, 404, { error: { code: 'NOT_FOUND', message: 'API route not found.', retryable: false } });
}).listen(port, '127.0.0.1', () => { console.info(`BriefReady API listening on http://127.0.0.1:${port}`); });
