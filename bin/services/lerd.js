'use strict';

const { executeNodeHttp } = require('./transport/nodeHttp');

async function lerdApiGet(apiPath) {
  const base = process.env.LERD_API_URL;
  const token = process.env.LERD_API_TOKEN;
  if (!base) return null;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base.replace(/\/+$/, '')}${apiPath}`, { headers });
  if (!res.ok) return null;
  return res.json();
}

async function listLocalTargets() {
  const [sitesData, servicesData] = await Promise.all([
    lerdApiGet('/api/sites').catch(() => null),
    lerdApiGet('/api/services').catch(() => null)
  ]);
  const sites = (Array.isArray(sitesData) ? sitesData : (sitesData && sitesData.sites) || []).map((s) => ({
    name: s.name || s.Name,
    domain: (s.domains && s.domains[0]) || s.domain || `${s.name}.test`,
    framework: s.framework || s.Framework || 'custom',
    secured: Boolean(s.secured || s.Secured)
  }));
  const services = (Array.isArray(servicesData) ? servicesData : (servicesData && servicesData.services) || []).map((svc) => ({
    name: svc.name || svc.Name,
    running: Boolean(svc.running || svc.Running),
    port: svc.port || svc.Port || ''
  }));
  return { sites, services, available: Boolean(process.env.LERD_API_URL) };
}

const PROBE_PATHS = ['/openapi.json', '/swagger.json', '/swagger/v1/swagger.json', '/api-docs', '/v3/api-docs', '/docs/api.json'];

async function discoverOpenApi(baseUrl) {
  const origin = String(baseUrl || '').replace(/\/+$/, '');
  for (const p of PROBE_PATHS) {
    try {
      const res = await executeNodeHttp(`${origin}${p}`, { method: 'GET', headers: { Accept: 'application/json' } }, { timeoutMs: 4000, followRedirects: true, insecure: true });
      if (res.ok && res.isJson) {
        const doc = JSON.parse(res.body);
        if (doc && (doc.openapi || doc.swagger) && doc.paths) return { foundUrl: `${origin}${p}`, spec: doc };
      }
    } catch { /* next */ }
  }
  throw new Error(`No OpenAPI/Swagger spec found at ${origin}`);
}

module.exports = { listLocalTargets, discoverOpenApi };