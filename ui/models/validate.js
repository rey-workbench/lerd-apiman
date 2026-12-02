(() => {
  window.UI = window.UI || {};

  function parseJsonLoose(text) {
    const cleaned = String(text || '').replace(/\{\{[^}]+\}\}/g, '1');
    try { JSON.parse(cleaned); return null; } catch (err) { return err.message; }
  }

  function validateAuth(auth = {}) {
    const t = auth.type || 'none';
    const miss = (key, title, message, hint) => ({ tab: 'auth', selector: `[data-spot="auth-${key}"]`, title, message, hint });
    if (t === 'bearer' && !String(auth.token || '').trim()) return miss('token', 'Bearer token is empty', 'Enter an access token or {{variable}} for Bearer auth.', 'Or switch Auth Type to No Auth.');
    if ((t === 'basic' || t === 'digest') && !String(auth.username || '').trim()) return miss('username', 'Username is required', `Enter a username for ${t === 'basic' ? 'Basic' : 'Digest'} authentication.`, 'Password can be left blank if not required.');
    if (t === 'apikey' && !String(auth.key || '').trim()) return miss('key', 'API Key name is empty', 'Specify the header or query parameter name.', 'Example: X-API-Key');
    if (t === 'apikey' && !String(auth.value || '').trim()) return miss('value', 'API Key value is empty', 'Enter the API key value or {{variable}}.');
    if (t === 'oauth2' && auth.grantType !== 'manual' && !String(auth.token || '').trim() && !String(auth.tokenUrl || '').trim()) return miss('tokenUrl', 'OAuth 2.0 Token URL required', 'Enter the Token URL to fetch a token, or paste an existing Access Token.');
    if (t === 'aws' && !String(auth.accessKey || '').trim()) return miss('accessKey', 'AWS Access Key ID required', 'Enter your Access Key ID for SigV4 signing.');
    if (t === 'aws' && !String(auth.secretKey || '').trim()) return miss('secretKey', 'AWS Secret Key required', 'Enter your Secret Access Key for SigV4 signing.');
    if (t === 'azure' && !String(auth.account || '').trim()) return miss('account', 'Storage Account required', 'Enter the Azure Storage account name.');
    if (t === 'azure' && !String(auth.secretKey || '').trim()) return miss('secretKey', 'Account Key required', 'Enter the Base64 Azure Storage account key.');
    if (t === 'gcp' && !String(auth.token || '').trim() && !String(auth.saJson || '').trim()) return miss('saJson', 'Service Account JSON required', 'Paste the GCP Service Account JSON key, or provide an Access Token.');
    if (t === 'jwt' && !String(auth.jwtSecret || '').trim()) return miss('jwtSecret', 'JWT Secret / Key required', 'Enter an HMAC secret or PEM private key to sign the JWT.');
    if (t === 'oauth1' && !String(auth.consumerKey || '').trim()) return miss('consumerKey', 'Consumer Key required', 'Enter your OAuth 1.0a Consumer Key.');
    if (t === 'hawk' && (!String(auth.hawkId || '').trim() || !String(auth.hawkKey || '').trim())) return miss(!String(auth.hawkId || '').trim() ? 'hawkId' : 'hawkKey', 'Hawk credentials required', 'Enter both Hawk ID and Hawk Key.');
    if (t === 'akamai' && (!String(auth.clientToken || '').trim() || !String(auth.accessToken || '').trim() || !String(auth.clientSecret || '').trim())) return miss('clientToken', 'Akamai EdgeGrid credentials required', 'Fill in Client Token, Access Token, and Client Secret.');
    return null;
  }

  window.UI.validateRequest = function validateRequest(req = {}) {
    const url = String(req.url || '').trim();
    if (!url) {
      return {
        selector: '[data-spot="url"]',
        title: 'Endpoint URL is empty',
        message: 'Enter the request URL before clicking Send.',
        hint: req.protocol === 'ws' ? 'Example: wss://echo.websocket.events' : 'Example: https://api.example.test/v1/users'
      };
    }
    if (!url.startsWith('{{') && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
      return {
        selector: '[data-spot="url"]',
        title: 'Missing URL protocol',
        message: 'URL must start with http://, https://, ws://, wss://, or a {{variable}}.',
        hint: `Try: https://${url}`
      };
    }
    if (req.protocol === 'graphql') {
      if (!String(req.query || '').trim()) return { tab: 'body', selector: '[data-spot="gql-query"]', title: 'GraphQL query is empty', message: 'Write a GraphQL query or mutation to execute.', hint: 'Example: query { viewer { id } }' };
      if (String(req.variables || '').trim()) {
        const err = parseJsonLoose(req.variables);
        if (err) return { tab: 'body', selector: '[data-spot="gql-vars"]', title: 'Invalid GraphQL variables JSON', message: err, hint: 'Variables must be valid JSON, e.g. {"id": 1}' };
      }
    }
    if (req.protocol === 'grpc' && !String(req.query || '').trim()) {
      return { tab: 'body', selector: '[data-spot="grpc-method"]', title: 'gRPC Service/Method required', message: 'Enter the target gRPC service and method.', hint: 'Format: package.Service/Method' };
    }
    const mode = req.bodyMode || 'none';
    if (req.protocol !== 'graphql' && req.protocol !== 'grpc' && req.protocol !== 'ws') {
      if (mode === 'json' && String(req.body || '').trim()) {
        const err = parseJsonLoose(req.body);
        if (err) return { tab: 'body', selector: '[data-spot="body-text"]', title: 'Invalid JSON body', message: err, hint: 'Fix JSON syntax (quotes, commas, brackets) or click Prettify.' };
      }
      if (mode === 'binary' && !req.binaryBase64 && !String(req.binaryPath || '').trim()) {
        return { tab: 'body', selector: '[data-spot="binary-drop"]', title: 'Binary file not selected', message: 'Click or drag & drop a file here, or type a local file path below.', hint: 'Switch Body mode to None if you do not need to upload a file.' };
      }
      if (mode === 'multipart' && (req.multipart || []).some((r) => r.enabled !== false && r.type === 'file' && !r.contentBase64 && !String(r.value || '').trim())) {
        return { tab: 'body', selector: '[data-spot="mp-file-empty"]', title: 'Multipart file not selected', message: 'Drop or click to choose a file for this multipart field.', hint: 'Or switch this row type back to Text.' };
      }
    }
    return validateAuth(req.auth);
  };

  window.UI.diagnoseError = function diagnoseError(rawMsg) {
    const m = String(rawMsg || '');
    if (/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|Invalid URL|ERR_INVALID_URL/i.test(m)) {
      return { selector: '[data-spot="url"]', title: 'Cannot reach endpoint', message: m, hint: 'Verify the hostname, port, and that the target server is running.' };
    }
    if (/CERT_|DEPTH_ZERO_SELF_SIGNED|UNABLE_TO_VERIFY|TLS|SSL|certificate/i.test(m)) {
      return { tab: 'settings', selector: '[data-spot="tab-settings"]', title: 'TLS certificate error', message: m, hint: 'Enable "Skip TLS verification" in Settings for self-signed local domains.' };
    }
    if (/ETIMEDOUT|timeout|aborted/i.test(m)) {
      return { tab: 'settings', selector: '[data-spot="tab-settings"]', title: 'Request timed out', message: m, hint: 'Increase Timeout (ms) in Settings or check if the server is hanging.' };
    }
    if (/OAuth|token|GCP|JWT|SigV4|Auth/i.test(m)) {
      return { tab: 'auth', selector: '[data-spot="tab-auth"]', title: 'Authentication failed', message: m, hint: 'Check credentials in the Auth tab.' };
    }
    return null;
  };
})();
