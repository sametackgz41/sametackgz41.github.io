// Sign-in helper for the live editor on abdulsametacikgoz.com (Cloudflare Worker at auth.abdulsametacikgoz.com).
// It lets the owner sign in with GitHub through a GitHub App and hands the short-lived (8 h) user token back to
// the editor window. The client secret lives only in the Worker's secrets, never in the site or the repo.
//
// Settings (wrangler.toml / Worker secrets):
//   GITHUB_CLIENT_ID      GitHub App client ID (public)
//   GITHUB_CLIENT_SECRET  GitHub App client secret (secret: `wrangler secret put GITHUB_CLIENT_SECRET`)
//   ALLOWED_USER          only this GitHub login may sign in
//   SITE_ORIGIN           the site that receives the token
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const site = env.SITE_ORIGIN || 'https://abdulsametacikgoz.com';

    if (url.pathname === '/login') {
      const state = crypto.randomUUID();
      const gh = new URL('https://github.com/login/oauth/authorize');
      gh.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
      gh.searchParams.set('redirect_uri', url.origin + '/callback');
      gh.searchParams.set('state', state);
      return new Response(null, { status: 302, headers: {
        Location: gh.toString(),
        'Set-Cookie': `gh_state=${state}; Path=/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        'Cache-Control': 'no-store'
      } });
    }

    if (url.pathname === '/callback') {
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const cookie = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)gh_state=([^;]+)/);
      if (!code || !state || !cookie || cookie[1] !== state) return page(site, { error: 'Giriş isteği doğrulanamadı. Tekrar dene.' });

      const res = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: url.origin + '/callback' })
      });
      const data = await res.json().catch(() => ({}));
      if (!data.access_token) return page(site, { error: 'GitHub girişi tamamlanamadı (' + (data.error || res.status) + ').' });

      // Only the site owner may get a token, even though GitHub would also limit what others could do.
      const who = await fetch('https://api.github.com/user', {
        headers: { Authorization: 'Bearer ' + data.access_token, Accept: 'application/vnd.github+json', 'User-Agent': 'site-editor-auth' }
      }).then(r => r.json()).catch(() => ({}));
      if (!who.login || who.login.toLowerCase() !== String(env.ALLOWED_USER || '').toLowerCase()) {
        return page(site, { error: 'Bu hesabın siteyi düzenleme izni yok.' });
      }
      return page(site, { token: data.access_token, expires_in: data.expires_in || 0, login: who.login });
    }

    return new Response('Not found', { status: 404 });
  }
};

// Small page shown in the sign-in popup: passes the result to the editor (only to the site's own origin) and closes.
function page(site, result) {
  const payload = JSON.stringify(Object.assign({ type: 'site-editor-auth' }, result)).replace(/</g, '\u003c');
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>GitHub girişi</title><body style="font:16px system-ui,sans-serif;padding:24px;text-align:center">
<p id="m">${result.error ? escapeHtml(result.error) : 'Giriş yapıldı, bu pencere kapanıyor…'}</p>
<script>
  var r = ${payload};
  if (window.opener) { window.opener.postMessage(r, ${JSON.stringify(site)}); if (!r.error) window.close(); }
  else if (!r.error) document.getElementById('m').textContent = 'Bu pencereyi kapatıp düzenleme sayfasından tekrar dene.';
</script></body>`;
  return new Response(html, { headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
    'Set-Cookie': 'gh_state=; Path=/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
  } });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
