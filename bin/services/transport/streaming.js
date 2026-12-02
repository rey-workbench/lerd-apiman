'use strict';

const net = require('node:net');
const { formatBody } = require('./nodeHttp');

async function executeSse(req, timeoutMs = 5000) {
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 8000));
  const events = [];
  try {
    const res = await fetch(req.url, { headers: { Accept: 'text/event-stream', ...req.headers }, signal: controller.signal });
    const reader = res.body && res.body.getReader ? res.body.getReader() : null;
    const dec = new TextDecoder();
    if (reader) {
      while (events.length < 20) {
        const { done, value } = await reader.read().catch(() => ({ done: true }));
        if (done) break;
        events.push(dec.decode(value, { stream: true }));
        if (events.join('').length > 32768) break;
      }
    }
    return {
      ok: res.ok, status: res.status, statusText: res.statusText || 'SSE',
      durationMs: Math.round(performance.now() - start),
      headers: Object.fromEntries(res.headers.entries()), cookies: [], contentType: 'text/event-stream',
      ...formatBody(events.join('') || '(stream opened, no events yet)')
    };
  } finally {
    clearTimeout(timer);
  }
}

function executeMqtt(req, timeoutMs = 4000) {
  const parsed = new URL(req.url);
  const host = parsed.hostname;
  const port = Number(parsed.port) || 1883;
  const topic = parsed.pathname.replace(/^\/+/, '') || req.query || 'apiman/test';
  const payload = Buffer.from(req.body || 'ping', 'utf8');
  const start = performance.now();
  const str = (s) => { const b = Buffer.from(s, 'utf8'); return Buffer.concat([Buffer.from([(b.length >> 8) & 255, b.length & 255]), b]); };
  const connVar = Buffer.concat([str('MQTT'), Buffer.from([4, 2, 0, 30]), str(`apiman_${Date.now() % 10000}`)]);
  const connPkt = Buffer.concat([Buffer.from([0x10, connVar.length]), connVar]);
  const pubVar = Buffer.concat([str(topic), payload]);
  const pubPkt = Buffer.concat([Buffer.from([0x30, pubVar.length]), pubVar]);

  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port });
    const timer = setTimeout(() => { sock.destroy(); reject(new Error('MQTT timeout')); }, timeoutMs);
    sock.on('connect', () => { sock.write(connPkt); });
    sock.on('data', (chunk) => {
      if (chunk[0] === 0x20 && chunk[3] === 0) {
        sock.write(pubPkt);
        clearTimeout(timer);
        sock.end();
        resolve({ ok: true, status: 200, statusText: 'MQTT Published', durationMs: Math.round(performance.now() - start), headers: {}, cookies: [], contentType: 'application/json', ...formatBody(JSON.stringify({ topic, bytes: payload.length }, null, 2)) });
      }
    });
    sock.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

async function executeSocketIo(req, timeoutMs = 5000) {
  const parsed = new URL(req.url);
  const base = `${parsed.protocol === 'wss:' ? 'https:' : parsed.protocol === 'ws:' ? 'http:' : parsed.protocol}//${parsed.host}`;
  const start = performance.now();
  const pollRes = await fetch(`${base}/socket.io/?EIO=4&transport=polling`, { signal: AbortSignal.timeout(timeoutMs) });
  const text = await pollRes.text();
  const sidMatch = text.match(/"sid":"([^"]+)"/);
  const sid = sidMatch ? sidMatch[1] : '';
  if (sid && req.body) {
    await fetch(`${base}/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`, {
      method: 'POST', body: `42${req.body}`, signal: AbortSignal.timeout(timeoutMs)
    });
  }
  return {
    ok: pollRes.ok, status: pollRes.status, statusText: 'Socket.IO',
    durationMs: Math.round(performance.now() - start), headers: {}, cookies: [], contentType: 'text/plain',
    ...formatBody(text)
  };
}

module.exports = { executeSse, executeMqtt, executeSocketIo };