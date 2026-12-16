// Lists the add-on's versions on addons.mozilla.org; with --prune, deletes every LISTED version that is
// still awaiting review except the newest one, so Mozilla reviews one version, not four.
// Unlisted (GitHub) versions are never touched. Keys come from the environment (AMO_JWT_ISSUER/SECRET).
import crypto from 'crypto';
const ID = encodeURIComponent('arabic-rtl@mr-medo-maker'), API = 'https://addons.mozilla.org/api/v5/addons/addon/' + ID;
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const body = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ iss: process.env.AMO_JWT_ISSUER, jti: crypto.randomUUID(), iat: now, exp: now + 60 });
  return body + '.' + crypto.createHmac('sha256', process.env.AMO_JWT_SECRET).update(body).digest('base64url');
}
const call = (path, method = 'GET') => fetch(API + path, { method, headers: { Authorization: 'JWT ' + jwt() } });
const r = await call('/versions/?filter=all_with_unlisted&page_size=50');
if (!r.ok) { console.log('AMO error', r.status, (await r.text()).slice(0, 200)); process.exit(1); }
const vs = (await r.json()).results;
for (const v of vs) console.log(`${v.version.padEnd(10)} ${v.channel.padEnd(9)} ${v.file?.status}`);
if (process.argv.includes('--prune')) {
  const pending = vs.filter(v => v.channel === 'listed' && v.file?.status === 'unreviewed');
  const keep = pending.sort((a, b) => b.id - a.id)[0];
  for (const v of pending) if (v !== keep) {
    const d = await call(`/versions/${v.id}/`, 'DELETE');
    console.log(`deleted ${v.version}: ${d.status}`);
  }
}
