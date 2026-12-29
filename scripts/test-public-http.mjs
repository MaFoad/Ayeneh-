import assert from 'node:assert/strict';

const base=(process.env.AYENEH_BASE_URL||'https://ayeneh-staging.minab16000.workers.dev').replace(/\/$/,'');
assert.equal(new URL(base).hostname,'ayeneh-staging.minab16000.workers.dev','Safety stop: public smoke tests are staging-only.');
const root=await fetch(base+'/');
assert.equal(root.status,200,'staging home page must load');
const html=await root.text();
assert.match(html,/<title>آیینه/);
assert.match(html,/src="\/vendor\/qrcode\.min\.js"/);
assert.doesNotMatch(html,/api\.qrserver\.com/,'QR generation must not depend on a third party');

const library=await fetch(base+'/vendor/qrcode.min.js');
assert.equal(library.status,200,'same-origin QR library route must load');
assert.match(library.headers.get('content-type')||'',/javascript/i);
const libraryText=await library.text();
assert.match(libraryText,/QRCode/);

const salons=await fetch(base+'/api/salons');
assert.equal(salons.status,200,'public salon directory must respond');
const data=await salons.json();
assert.ok(Array.isArray(data));
assert.ok(data.some(s=>s.public_code),'at least one approved salon code must be visible');

const malformed=await fetch(base+'/api/identifier?code=invalid-code');
assert.equal(malformed.status,400,'malformed identifiers must be rejected');
const privateCode=await fetch(base+'/api/identifier?code=AY-R-000000000000');
assert.equal(privateCode.status,401,'private identifiers must require authentication');

console.log('PASS: staging HTTP smoke (home, same-origin QR library, public salons, malformed/private code guards); read-only, no login, no bookings/orders created.');
