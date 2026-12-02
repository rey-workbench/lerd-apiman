'use strict';

const AUTH_TYPES = [
  'none', 'inherit', 'bearer', 'basic', 'apikey', 'oauth2',
  'digest', 'aws', 'azure', 'gcp', 'jwt', 'oauth1', 'hawk', 'akamai', 'csrf'
];
const AUTH_STR_KEYS = [
  'token', 'prefix', 'username', 'password', 'key', 'value', 'tokenUrl', 'clientId',
  'clientSecret', 'scope', 'accessKey', 'secretKey', 'sessionToken', 'region', 'service',
  'account', 'saJson', 'jwtSecret', 'jwtClaims', 'jwtAlg', 'consumerKey', 'consumerSecret',
  'tokenSecret', 'signatureMethod', 'hawkId', 'hawkKey', 'hawkAlg', 'clientToken',
  'accessToken', 'csrfUrl', 'csrfCookie', 'csrfHeader'
];

function normalizeAuth(raw = {}) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const out = {
    type: AUTH_TYPES.includes(s.type) ? s.type : 'none',
    in: s.in === 'query' ? 'query' : 'header',
    grantType: ['client_credentials', 'password', 'refresh_token', 'manual'].includes(s.grantType) ? s.grantType : 'client_credentials'
  };
  for (const k of AUTH_STR_KEYS) {
    if (s[k] !== undefined && s[k] !== '') out[k] = String(s[k]);
  }
  return out;
}

module.exports = { AUTH_TYPES, normalizeAuth };