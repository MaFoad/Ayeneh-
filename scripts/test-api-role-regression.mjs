import assert from 'node:assert/strict';

const base=(process.env.AYENEH_BASE_URL||'https://ayeneh-staging.minab16000.workers.dev').replace(/\/$/,'');
if(new URL(base).hostname!=='ayeneh-staging.minab16000.workers.dev'&&process.env.AYENEH_ALLOW_NON_STAGING!=='1')throw new Error('Safety stop: this regression suite targets staging only. Set AYENEH_ALLOW_NON_STAGING=1 to override.');
const roles=['customer','owner','admin'];
const envNames={customer:['AYENEH_CUSTOMER_PHONE','AYENEH_CUSTOMER_PASSWORD'],owner:['AYENEH_OWNER_PHONE','AYENEH_OWNER_PASSWORD'],admin:['AYENEH_ADMIN_PHONE','AYENEH_ADMIN_PASSWORD']};
const sessions={};
async function request(path,{role,method='GET',body}={}){const headers={};if(role)headers.cookie=sessions[role];if(body!==undefined){headers['content-type']='application/json';headers.origin=base;}return fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});}
for(const role of roles){const [phoneKey,passwordKey]=envNames[role],phone=process.env[phoneKey],password=process.env[passwordKey];assert.ok(phone&&password,'Set '+phoneKey+' and '+passwordKey+' locally; do not share them.');const r=await fetch(base+'/api/login',{method:'POST',headers:{'content-type':'application/json',origin:base},body:JSON.stringify({phone,password})});assert.equal(r.status,200,role+' login failed');const cookie=r.headers.get('set-cookie')?.match(/s=[a-f0-9]{64}/)?.[0];assert.ok(cookie,role+' session cookie missing');sessions[role]=cookie;const me=await request('/api/me',{role});assert.equal(me.status,200);assert.equal((await me.json()).me.role,role);}
let passed=0;
async function expect(role,path,expected,method='GET',body){const r=await request(path,{role,method,body});assert.ok(expected.includes(r.status),role+' '+method+' '+path+': expected '+expected.join('/')+' got '+r.status+'; '+await r.clone().text());passed++;}
const adminOnly=['/api/admin/overview','/api/admin/salons','/api/admin/orders','/api/admin/catalog','/api/admin/reports','/api/admin/audit','/api/admin/reviews','/api/feedback'];
const ownerOnly=['/api/my-salon','/api/team','/api/account','/api/owner/reports'];
for(const path of adminOnly){await expect('admin',path,[200]);await expect('owner',path,[403]);await expect('customer',path,[403]);}
for(const path of ownerOnly){await expect('owner',path,path==='/api/owner/reports'?[200,400]:[200]);await expect('customer',path,[403]);await expect('admin',path,[403]);}
for(const role of roles)await expect(role,'/api/bookings',[200]);
await expect('owner','/api/orders',[400],'POST',{quantity:1});
await expect('customer','/api/orders',[403],'POST',{quantity:1});
await expect('admin','/api/orders',[403],'POST',{quantity:1});

async function lookup(role,code,allowed){const r=await request('/api/identifier?code='+encodeURIComponent(code),{role});assert.ok(allowed.includes(r.status),(role||'anonymous')+' identifier '+code+' expected '+allowed.join('/')+' got '+r.status+' '+await r.clone().text());if(r.status===200)return r.json();return null;}
const publicSalonsResponse=await fetch(base+'/api/salons');assert.equal(publicSalonsResponse.status,200);const publicSalons=await publicSalonsResponse.json();const publicSalon=publicSalons.find(x=>x.public_code);
assert.ok(publicSalon,'Staging fixture missing: at least one approved salon with public_code is required.');
await lookup(null,publicSalon.public_code,[200]);await lookup(null,publicSalon.public_code.toLowerCase(),[200]);await lookup('customer',publicSalon.public_code,[200]);passed+=3;
await lookup(null,'invalid-code',[400]);await lookup(null,'AY-S-000000000000',[404]);await lookup(null,'AY-R-000000000000',[401]);passed+=3;
const customerBookings=await (await request('/api/bookings',{role:'customer'})).json();
const customerBooking=customerBookings.find(x=>x.public_code);
assert.ok(customerBooking,'Staging fixture missing: customer account needs at least one booking with public_code.');
{const code=customerBooking.public_code;const own=await lookup('customer',code,[200]);assert.equal(own.kind,'booking');await lookup(null,code,[401]);await lookup('admin',code,[200]);passed+=3;}
const ownerAccount=await (await request('/api/account',{role:'owner'})).json();
const ownerOrder=ownerAccount.orders?.find(x=>x.public_code);
assert.ok(ownerOrder,'Staging fixture missing: owner account needs at least one order with public_code.');
{const code=ownerOrder.public_code;const own=await lookup('owner',code,[200]);assert.equal(own.kind,'order');await lookup(null,code,[401]);await lookup('customer',code,[404]);await lookup('admin',code,[200]);passed+=4;}
const ownerTeam=await (await request('/api/team',{role:'owner'})).json();
const ownerStylist=Array.isArray(ownerTeam)?ownerTeam.find(x=>x.public_code):null;
assert.ok(ownerStylist,'Staging fixture missing: owner account needs at least one team stylist with public_code.');
{const code=ownerStylist.public_code;const own=await lookup('owner',code,[200]);assert.equal(own.kind,'stylist');await lookup(null,code,[401]);await lookup('customer',code,[404]);await lookup('admin',code,[200]);passed+=4;}
console.log('PASS: authenticated role regression ('+passed+' access assertions) on '+base+'; no orders or bookings were created.');
