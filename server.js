import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
};

export const server = http.createServer(async (req, res) => {
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Length': Buffer.byteLength(body), 'X-Content-Type-Options': 'nosniff', ...headers });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'Method not allowed', { Allow: 'GET, HEAD' });

  let name;
  try {
    name = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return send(400, 'Bad request');
  }
  const file = path.join(PUBLIC, name.endsWith('/') ? name + 'index.html' : name);
  const type = TYPES[path.extname(file)];
  // Only known file types inside public/ are ever served.
  if (!type || !file.startsWith(PUBLIC + path.sep)) return send(404, 'Not found');

  try {
    const body = await readFile(file);
    send(200, body, { 'Content-Type': type, 'Cache-Control': type === 'image/jpeg' ? 'max-age=3600' : 'no-cache' });
  } catch {
    send(404, 'Not found');
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3220;
  const host = process.env.HOST || 'localhost';
  server.listen(port, host, () => console.log(`Go Manjono is running at http://${host}:${port}`));
}
