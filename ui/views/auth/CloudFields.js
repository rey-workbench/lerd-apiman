(() => {
  window.UI = window.UI || {};

  window.UI.renderCloudAuthFields = function renderCloudAuthFields(auth, upd) {
    const { el, Input, Textarea, Select, Button } = window.UI;
    const t = auth.type;
    const f = (label, key, ph, type = 'text') => el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, label),
      Input({ type, value: auth[key] || '', spot: `auth-${key}`, placeholder: ph, mono: true, onInput: (e) => upd({ [key]: e.target.value }) })
    );
    const fetchToken = async (reqKey, reqTitle) => {
      if (!String(auth[reqKey] || '').trim()) return window.UI.Spotlight.show({ selector: `[data-spot="auth-${reqKey}"]`, title: reqTitle, message: 'Fill in this field before fetching a token.' });
      try {
        const res = await window.UI.api('auth', 'POST', { auth });
        if (res.access_token) upd({ token: res.access_token }, true);
      } catch (err) {
        window.UI.Spotlight.show({ selector: `[data-spot="auth-${reqKey}"]`, title: 'Token fetch failed', message: err.message });
      }
    };

    if (t === 'oauth2') {
      return [
        el('div', { class: 'apiman-split' },
          el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Grant Type'), Select({
            options: [{ value: 'client_credentials', label: 'Client Credentials' }, { value: 'password', label: 'Password' }, { value: 'refresh_token', label: 'Refresh Token' }, { value: 'manual', label: 'Manual Token' }],
            value: auth.grantType || 'client_credentials', onChange: (v) => upd({ grantType: v }, true)
          })),
          f('Token URL', 'tokenUrl', 'https://auth.example.test/oauth/token')
        ),
        el('div', { class: 'apiman-split' }, f('Client ID', 'clientId', '{{client_id}}'), f('Client Secret', 'clientSecret', '{{client_secret}}', 'password')),
        auth.grantType === 'password' ? el('div', { class: 'apiman-split' }, f('Username', 'username', 'user'), f('Password', 'password', 'pass', 'password')) : null,
        el('div', { class: 'apiman-split' }, f('Scope', 'scope', 'read write'), f('Header Prefix', 'prefix', 'Bearer')),
        el('div', { class: 'apiman-row' },
          el('div', { class: 'apiman-grow' }, f('Access Token (auto-fetched if empty)', 'token', '{{access_token}}')),
          Button({ icon: 'key', label: 'Fetch Token', size: 'sm', onClick: () => fetchToken('tokenUrl', 'Token URL required') })
        )
      ].filter(Boolean);
    }
    if (t === 'aws') {
      return [
        el('div', { class: 'apiman-split' }, f('Access Key ID', 'accessKey', 'AKIA...'), f('Secret Access Key', 'secretKey', 'secret', 'password')),
        el('div', { class: 'apiman-split' }, f('AWS Region', 'region', 'us-east-1'), f('Service Name', 'service', 's3 / execute-api')),
        f('Session Token (optional)', 'sessionToken', 'IQoJb3JpZ2lu...')
      ];
    }
    if (t === 'azure') return [el('div', { class: 'apiman-split' }, f('Storage Account', 'account', 'mystorageaccount'), f('Account Key (Base64)', 'secretKey', 'key==', 'password'))];
    if (t === 'gcp') {
      return [
        f('Scope', 'scope', 'https://www.googleapis.com/auth/cloud-platform'),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Service Account JSON'), Textarea({ value: auth.saJson || '', spot: 'auth-saJson', placeholder: '{"client_email":"...","private_key":"..."}', onInput: (e) => upd({ saJson: e.target.value }) })),
        el('div', { class: 'apiman-row' },
          el('div', { class: 'apiman-grow' }, f('Access Token (auto-exchanged if empty)', 'token', 'ya29...')),
          Button({ icon: 'key', label: 'Fetch Token', size: 'sm', onClick: () => fetchToken('saJson', 'Service Account JSON required') })
        )
      ];
    }
    if (t === 'jwt') {
      return [
        el('div', { class: 'apiman-split' },
          el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Algorithm'), Select({ options: ['HS256', 'RS256', 'ES256'], value: auth.jwtAlg || 'HS256', onChange: (v) => upd({ jwtAlg: v }) })),
          f('Header Prefix', 'prefix', 'Bearer')
        ),
        f('Secret or Private Key (PEM)', 'jwtSecret', 'secret or -----BEGIN PRIVATE KEY-----', 'password'),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Payload Claims (JSON)'), Textarea({ value: auth.jwtClaims || '', placeholder: '{"sub":"123","role":"admin"}', onInput: (e) => upd({ jwtClaims: e.target.value }) }))
      ];
    }
    if (t === 'oauth1') {
      return [
        el('div', { class: 'apiman-split' }, f('Consumer Key', 'consumerKey', 'ck_...'), f('Consumer Secret', 'consumerSecret', 'cs_...', 'password')),
        el('div', { class: 'apiman-split' }, f('Access Token', 'token', 'tok_...'), f('Token Secret', 'tokenSecret', 'ts_...', 'password')),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Signature Method'), Select({ options: ['HMAC-SHA1', 'HMAC-SHA256'], value: auth.signatureMethod || 'HMAC-SHA1', onChange: (v) => upd({ signatureMethod: v }) }))
      ];
    }
    if (t === 'hawk') return [el('div', { class: 'apiman-split' }, f('Hawk ID', 'hawkId', 'dh37fgj492je'), f('Hawk Key', 'hawkKey', 'werxhqb98rpaxn39848xrunpaw3489ru', 'password'))];
    if (t === 'akamai') return [el('div', { class: 'apiman-split' }, f('Client Token', 'clientToken', 'akab-...'), f('Access Token', 'accessToken', 'akab-...')), f('Client Secret', 'clientSecret', 'secret', 'password')];
    if (t === 'csrf') return [el('div', { class: 'apiman-split' }, f('CSRF URL (default /sanctum/csrf-cookie)', 'csrfUrl', 'https://app.test/sanctum/csrf-cookie'), f('Cookie Name', 'csrfCookie', 'XSRF-TOKEN')), f('Header Name', 'csrfHeader', 'X-XSRF-TOKEN')];
    return [];
  };
})();