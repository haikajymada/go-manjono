import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { server } from '../server.js';

let port;
before(() => new Promise(ok => server.listen(0, '127.0.0.1', () => { port = server.address().port; ok(); })));
after(() => server.close());

// Raw requests, because fetch() tidies up "../" before sending.
const get = (path, method = 'GET') => new Promise((ok, fail) => {
  http.request({ host: '127.0.0.1', port, path, method, agent: false }, res => {
    const parts = [];
    res.on('data', d => parts.push(d)).on('end', () => ok({ status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(parts) }));
  }).on('error', fail).end();
});

test('serves the page, style and script', async () => {
  for (const [path, type] of [['/', 'text/html'], ['/style.css', 'text/css'], ['/game.js', 'text/javascript']]) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.ok(r.type.startsWith(type), path);
  }
});

test('every picture is a real JPEG', async () => {
  const files = ['sea', 'cards/back'];
  for (const c of ['red', 'green', 'blue', 'pink']) for (let n = 1; n <= 10; n++) files.push(`cards/${c}-${n}`);
  for (const p of ['octavia', 'shelly', 'pinch']) files.push(`players/${p}`, `players/${p}-mask`);
  assert.equal(files.length, 48);
  for (const f of files) {
    const r = await get(`/images/${f}.jpg`);
    assert.equal(r.status, 200, f);
    assert.equal(r.type, 'image/jpeg', f);
    assert.equal(r.body.subarray(0, 3).toString('hex'), 'ffd8ff', f);
  }
});

test('serves nothing outside public', async () => {
  for (const p of ['/../server.js', '/..%2fserver.js', '/..%5cserver.js', '/../package.json', '/missing.jpg', '/images/']) {
    assert.equal((await get(p)).status, 404, p);
  }
  assert.equal((await get('/%zz')).status, 400);
  assert.equal((await get('/', 'POST')).status, 405);
});
