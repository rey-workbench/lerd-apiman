'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const { executeSse, executeMqtt, executeSocketIo } = require('../../bin/services/transport/streaming');
const { executeRequest } = require('../../bin/services/transport/protocol');

test('unit/streaming: SSE, Socket.IO & JSON-RPC execute cleanly against local servers', async () => {
  let rpcBody = null;
  let sioPost = '';
  const srv = http.createServer((req, res) => {
    if (req.url === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('data: hello\n\n');
      return res.end();
    }
    if (req.url.startsWith('/socket.io/') && req.method === 'GET') {
      return res.end('0{"sid":"abc123"}');
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (req.url.startsWith('/socket.io/')) { sioPost = text; return res.end('ok'); }
      rpcBody = JSON.parse(text);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', result: 'pong', id: rpcBody.id }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const sse = await executeSse({ url: `${base}/events`, headers: {} }, 2000);
    assert.match(sse.body, /data: hello/);
    const sio = await executeSocketIo({ url: base, body: '["ping"]' }, 2000);
    assert.equal(sio.status, 200);
    assert.equal(sioPost, '42["ping"]');
    const rpc = await executeRequest({ protocol: 'jsonrpc', url: `${base}/rpc`, query: 'math.add', body: '[1,2]' });
    assert.deepEqual([rpcBody.method, rpcBody.params, JSON.parse(rpc.body).result], ['math.add', [1, 2], 'pong']);
  } finally {
    srv.close();
  }
});

test('unit/streaming: MQTT publishes packet after CONNACK from local TCP broker', async () => {
  let receivedPub = false;
  const broker = net.createServer((sock) => {
    sock.on('data', (buf) => {
      if (buf[0] === 0x10) sock.write(Buffer.from([0x20, 0x02, 0x00, 0x00]));
      if (buf[0] === 0x30) receivedPub = true;
    });
  });
  await new Promise((r) => broker.listen(0, '127.0.0.1', r));
  try {
    const res = await executeMqtt({ url: `mqtt://127.0.0.1:${broker.address().port}/demo/topic`, body: 'hi' }, 2000);
    assert.equal(res.status, 200);
    assert.equal(JSON.parse(res.body).topic, 'demo/topic');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(receivedPub, true);
  } finally {
    broker.close();
  }
});
