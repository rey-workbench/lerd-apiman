'use strict';

const { signJwt, signOAuth1, signHawk, buildDigestHeader, fetchOAuth2Token } = require('./signer');
const { signAwsV4, signAzureSharedKey, fetchGcpToken, signAkamaiEdgeGrid } = require('./cloud');

const hasHeader = (headers, name) => Object.keys(headers).some((k) => k.toLowerCase() === name.toLowerCase());

function applySyncAuth(method, url, headers, body, auth) {
  if (!auth || auth.type === 'none' || auth.type === 'inherit') return;
  if (hasHeader(headers, 'authorization') && auth.type !== 'apikey') return;
  const t = auth.type;
  if (t === 'bearer' && auth.token) headers.Authorization = `${auth.prefix || 'Bearer'} ${auth.token}`;
  else if (t === 'oauth2' && auth.token) headers.Authorization = `${auth.prefix || 'Bearer'} ${auth.token}`;
  else if (t === 'gcp' && auth.token) headers.Authorization = `Bearer ${auth.token}`;
  else if (t === 'basic' && (auth.username || auth.password)) headers.Authorization = `Basic ${Buffer.from(`${auth.username || ''}:${auth.password || ''}`, 'utf8').toString('base64')}`;
  else if (t === 'apikey' && auth.in !== 'query' && auth.key && !hasHeader(headers, auth.key)) headers[auth.key] = auth.value || '';
  else if (t === 'jwt' && auth.jwtSecret) headers.Authorization = `${auth.prefix || 'Bearer'} ${signJwt({ auth })}`;
  else if (t === 'oauth1' && auth.consumerKey) headers.Authorization = signOAuth1({ method, url, auth, body, contentType: headers['Content-Type'] || headers['content-type'] || '' });
  else if (t === 'hawk' && auth.hawkId) headers.Authorization = signHawk({ method, url, auth });
  else if (t === 'aws' && auth.accessKey && url) signAwsV4({ method, url, headers, body, auth });
  else if (t === 'azure' && auth.account && url) signAzureSharedKey({ method, url, headers, body, auth });
  else if (t === 'akamai' && auth.clientToken && url) signAkamaiEdgeGrid({ method, url, headers, body, auth });
}

async function applyCsrf(url, headers, auth, runHttp) {
  const target = auth.csrfUrl || new URL('/sanctum/csrf-cookie', url).toString();
  const res = await runHttp(target, { method: 'GET', headers: {} });
  const cookieName = auth.csrfCookie || 'XSRF-TOKEN';
  const hdrName = auth.csrfHeader || 'X-XSRF-TOKEN';
  const found = (res.cookies || []).find((c) => c.name === cookieName);
  if (found) {
    headers[hdrName] = decodeURIComponent(found.value);
    const cookieStr = (res.cookies || []).map((c) => `${c.name}=${c.value}`).join('; ');
    if (cookieStr && !hasHeader(headers, 'cookie')) headers.Cookie = cookieStr;
  }
}

async function executeWithDynamicAuth(runOnce, { req, url, init, options }) {
  const auth = req.auth || { type: 'none' };
  const execSimple = (u, i) => runOnce(u, i, { ...options, followRedirects: true });
  if (auth.type === 'oauth2' && !auth.token && auth.tokenUrl) {
    const data = await fetchOAuth2Token(auth, execSimple);
    init.headers.Authorization = `${auth.prefix || 'Bearer'} ${data.access_token}`;
  } else if (auth.type === 'gcp' && !auth.token) {
    const data = await fetchGcpToken(auth, execSimple);
    init.headers.Authorization = `Bearer ${data.access_token}`;
  } else if (auth.type === 'csrf') {
    await applyCsrf(url, init.headers, auth, execSimple);
  }
  const res = await runOnce(url, init, options);
  if (auth.type === 'digest' && res.status === 401 && res.headers && /digest\s+/i.test(res.headers['www-authenticate'] || '')) {
    const retryInit = { ...init, headers: { ...init.headers, Authorization: buildDigestHeader({ method: init.method, url, auth, wwwAuth: res.headers['www-authenticate'] }) } };
    return runOnce(url, retryInit, options);
  }
  return res;
}

function resolveInheritedAuth(req, collections, collectionId) {
  if (!req.auth || req.auth.type !== 'inherit') return req;
  const col = (collections || []).find((c) => c.id === collectionId);
  const parentAuth = col && col.auth && col.auth.type !== 'inherit' ? col.auth : { type: 'none' };
  return { ...req, auth: parentAuth };
}

module.exports = { hasHeader, applySyncAuth, executeWithDynamicAuth, resolveInheritedAuth };