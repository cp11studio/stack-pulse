const CMS_ORIGIN = 'https://baxri.com';
const GITHUB_AUTHORIZE = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN = 'https://github.com/login/oauth/access_token';

function response(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
}
function bytesToHex(bytes) { return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join(''); }
function hexToBytes(hex) { return new Uint8Array((hex.match(/.{2}/g) || []).map(x => parseInt(x, 16))); }
function randomHex(size = 24) { const bytes = crypto.getRandomValues(new Uint8Array(size)); return bytesToHex(bytes); }
async function sign(value, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToHex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value)));
}
async function verify(value, signature, secret) {
  const expected = await sign(value, secret);
  const a = hexToBytes(expected), b = hexToBytes(signature || '');
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}
function cookieValue(request, name) {
  const header = request.headers.get('Cookie') || '';
  const entry = header.split(';').map(x => x.trim()).find(x => x.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : '';
}
function popupPage(status, payload = {}) {
  const message = `authorization:github:${status}:${JSON.stringify(payload)}`;
  const safeMessage = JSON.stringify(message).replace(/</g, '\\u003c');
  const safeOrigin = JSON.stringify(CMS_ORIGIN);
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Baxri CMS authorization</title><body><p>Returning to Baxri CMS…</p><script>
    (function(){
      const target = ${safeOrigin};
      const send = () => {
        if (!window.opener) { document.body.textContent = 'Authorization window closed. You can close this tab.'; return; }
        window.opener.postMessage('authorizing:github', target);
        window.opener.postMessage(${safeMessage}, target);
        window.close();
      };
      send();
    })();
  </script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': `default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'`, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET') return response('Method not allowed', 405, { allow: 'GET' });
    if (url.pathname === '/') return response('Baxri CMS OAuth service is running.');

    if (url.pathname === '/auth') {
      if (!env.GITHUB_OAUTH_ID || !env.STATE_SECRET) return response('OAuth worker is missing required configuration.', 500);
      const provider = url.searchParams.get('provider');
      if (provider !== 'github') return response('Unsupported provider.', 400);
      const nonce = randomHex(24);
      const issuedAt = Math.floor(Date.now() / 1000).toString();
      const stateData = `${nonce}.${issuedAt}`;
      const signature = await sign(stateData, env.STATE_SECRET);
      const state = `${stateData}.${signature}`;
      const isPrivate = env.GITHUB_REPO_PRIVATE === '1';
      const scope = isPrivate ? 'repo,read:user,user:email' : 'public_repo,read:user,user:email';
      const callback = `${url.origin}/callback`;
      const authorize = new URL(GITHUB_AUTHORIZE);
      authorize.searchParams.set('client_id', env.GITHUB_OAUTH_ID);
      authorize.searchParams.set('redirect_uri', callback);
      authorize.searchParams.set('scope', scope);
      authorize.searchParams.set('state', state);
      return new Response(null, { status: 302, headers: { location: authorize.toString(), 'cache-control': 'no-store', 'set-cookie': `baxri_oauth_state=${encodeURIComponent(nonce)}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=600` } });
    }

    if (url.pathname === '/callback') {
      if (url.searchParams.get('provider') && url.searchParams.get('provider') !== 'github') return response('Unsupported provider.', 400);
      if (url.searchParams.has('error')) return popupPage('error', { error: 'GitHub authorization was cancelled or denied.' });
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state') || '';
      const cookieNonce = cookieValue(request, 'baxri_oauth_state');
      const parts = state.split('.');
      if (!code || parts.length !== 3 || !env.GITHUB_OAUTH_SECRET) return response('Missing or invalid OAuth callback parameters or Worker secret.', 400);
      const [nonce, issuedAt, signature] = parts;
      const age = Math.floor(Date.now() / 1000) - Number(issuedAt);
      const signatureValid = Number.isFinite(age) && age >= 0 && age <= 600 &&
        await verify(`${nonce}.${issuedAt}`, signature, env.STATE_SECRET || '');
      const cookieValid = Boolean(cookieNonce) && nonce === cookieNonce;
      if (!signatureValid || !cookieValid) {
        console.warn('Baxri OAuth state validation failed', {
          reason: !cookieValid ? 'state_cookie_missing_or_mismatch' : 'state_signature_or_age_invalid',
          cookiePresent: Boolean(cookieNonce),
          statePartsValid: parts.length === 3
        });
        return response('OAuth state validation failed. Close this window and try again.', 400, {
          'set-cookie': 'baxri_oauth_state=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0'
        });
      }

      const callback = `${url.origin}/callback`;
      const tokenResponse = await fetch(GITHUB_TOKEN, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'Baxri-CMS-OAuth' },
        body: JSON.stringify({ client_id: env.GITHUB_OAUTH_ID, client_secret: env.GITHUB_OAUTH_SECRET, code, redirect_uri: callback })
      });
      const tokenData = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || !tokenData.access_token) return popupPage('error', { error: 'GitHub token exchange failed. Check the OAuth App and Worker secrets.' });
      return new Response(popupPage('success', { token: tokenData.access_token }).body, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': 'baxri_oauth_state=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0', 'content-security-policy': `default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'`, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }
      });
    }
    return response('Not found', 404);
  }
};
