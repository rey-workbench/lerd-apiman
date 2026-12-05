'use strict';

const { execFile } = require('node:child_process');
const { normalizeRequest } = require('../../models/requestSchema');
const { formatBody } = require('./nodeHttp');
const { executeHttp } = require('./http');
const { executeSse, executeMqtt, executeSocketIo } = require('./streaming');

function executeWebSocket(req, timeoutMs = 4000) {
  if (typeof WebSocket !== 'function') throw new Error('Global WebSocket requires Node.js >= 21');
  const parsed = new URL(req.url);
  if (!['ws:', 'wss:'].includes(parsed.protocol)) throw new Error(`WebSocket requires ws:// or wss:// (got ${parsed.protocol})`);
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const messages = [];
    const ws = new WebSocket(parsed.toString());
    const finish = (statusText, ok = true, status = 101) => {
      clearTimeout(timer);
      try { ws.close(); } catch { /* ignore */ }
      resolve({ ok, status, statusText, durationMs: Math.round(performance.now() - start), headers: {}, cookies: [], contentType: 'text/plain', ...formatBody(messages.join('\n') || '(connected, no message received)') });
    };
    const timer = setTimeout(() => finish('WebSocket Timeout', false, 0), Math.min(timeoutMs, 10000));
    ws.addEventListener('open', () => { if (req.body) ws.send(req.body); else finish('Connected'); });
    ws.addEventListener('message', (ev) => { messages.push(typeof ev.data === 'string' ? ev.data : String(ev.data)); finish('Message Received'); });
    ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('WebSocket connection failed')); });
  });
}

function buildGrpcArgs(req) {
  const args = [];
  const raw = req.url.trim();
  const plaintext = raw.startsWith('http://') || raw.startsWith('plaintext://');
  const target = raw.replace(/^(https?|plaintext):\/\//, '').replace(/\/+$/, '');
  if (!target || target.startsWith('-')) throw new Error('Invalid gRPC target');
  const method = req.query ? req.query.trim() : '';
  if (method.startsWith('-')) throw new Error('Invalid gRPC method');
  if (plaintext) args.push('-plaintext');
  for (const [k, v] of Object.entries(req.headers || {})) args.push('-H', `${k}: ${v}`);
  if (req.body && req.body.trim()) args.push('-d', req.body.trim());
  args.push(target);
  if (method) args.push(method);
  return args;
}

function executeGrpc(req, timeoutMs) {
  const args = buildGrpcArgs(req);
  const start = performance.now();
  return new Promise((resolve, reject) => {
    execFile('grpcurl', args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') return reject(new Error('grpcurl not found in PATH; install grpcurl for gRPC support'));
      if (err) return reject(new Error((stderr || err.message).trim()));
      resolve({
        ok: true,
        status: 0,
        statusText: 'gRPC OK',
        durationMs: Math.round(performance.now() - start),
        headers: {},
        cookies: [],
        contentType: 'application/json',
        ...formatBody(stdout.trim())
      });
    });
  });
}

async function executeRequest(rawReq, { timeoutMs } = {}) {
  const req = normalizeRequest(rawReq);
  const effectiveTimeout = timeoutMs || req.options.timeoutMs || 30000;
  if (req.protocol === 'ws') return executeWebSocket(req, effectiveTimeout);
  if (req.protocol === 'grpc') return executeGrpc(req, effectiveTimeout);
  if (req.protocol === 'sse') return executeSse(req, effectiveTimeout);
  if (req.protocol === 'mqtt') return executeMqtt(req, effectiveTimeout);
  if (req.protocol === 'socketio') return executeSocketIo(req, effectiveTimeout);
  if (req.protocol === 'jsonrpc') {
    const rawBody = req.body && req.body.trim() ? JSON.parse(req.body) : [];
    const rpcBody = JSON.stringify({ jsonrpc: '2.0', method: req.query || 'ping', params: rawBody, id: 1 });
    return executeHttp({ ...req, protocol: 'http', method: 'POST', bodyMode: 'json', body: rpcBody }, effectiveTimeout);
  }
  return executeHttp(req, effectiveTimeout);
}

module.exports = { buildGrpcArgs, executeRequest };
