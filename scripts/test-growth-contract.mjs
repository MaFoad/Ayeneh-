import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const worker = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const atomicMigration = readFileSync(new URL('../migrations/20261227_order_grants_atomic.sql', import.meta.url), 'utf8');

const embedded = worker.match(/const INDEX_HTML = ("(?:\\.|[^"\\])*");/s);
assert.ok(embedded, 'Worker must contain its HTML asset');
assert.equal(JSON.parse(embedded[1]), html, 'Worker embedded HTML must match public/index.html');

const inline = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(inline, 'HTML must include its app script');
assert.doesNotThrow(() => new Function(inline[1]), 'Inline browser JavaScript must parse');

const moduleSource = worker
  .replace('export default{async fetch(req,env){', 'const __default={async fetch(req,env){')
  .replace(/\n};\s*$/, '\n}; return __default;');
assert.doesNotThrow(() => new Function(moduleSource), 'Worker JavaScript must parse');

const requiredRoutes = [
  '/api/register','/api/login','/api/logout','/api/me','/api/salons','/api/slots','/api/bookings','/api/booking-status',
  '/api/my-salon','/api/services','/api/closures','/api/catalog','/api/account','/api/orders',
  '/api/order-reference','/api/team','/api/booking-assign','/api/owner/reports',
  '/api/reviews','/api/reviews/create','/api/feedback','/api/admin/reviews',
  '/api/admin/feedback','/api/admin/reports','/api/admin/audit','/api/admin/orders',
  '/api/admin/catalog','/api/admin/overview','/api/admin/salons'
];
for (const route of requiredRoutes) assert.ok(worker.includes("p=='" + route + "'"), 'Missing route ' + route);

assert.ok(html.includes("v.salon_id=Number(f.dataset.salon)"), 'Booking form must bind the selected salon');
assert.ok(html.includes("type==='catalog-price'"), 'Admin must be able to edit catalog prices');
assert.ok(worker.includes('rateLimit(q,req,p,5,3600000)'), 'Registration rate limit must remain enabled');
assert.ok(worker.includes('rateLimit(q,req,p,12,900000)'), 'Login rate limit must remain enabled');
assert.ok(worker.includes("['per_user','per_salon'].includes(item.billing_unit)"), 'Per-user and salon subscriptions must be supported');
assert.ok(worker.includes("billing_unit==='per_salon'"), 'Salon subscription billing unit must be supported');
assert.ok(worker.includes("business_type==='salon'"), 'Full salon mode must be gated');
assert.ok(worker.includes('activePlan.seat_count-1'), 'Active staff must be limited by purchased seats');
assert.ok(worker.includes('o.quantity'), 'Subscription grants must retain purchased seat quantity');
assert.ok(schema.includes('seat_count INTEGER NOT NULL DEFAULT 1'), 'Subscription seat count must be stored');
assert.ok(html.includes('آرایشگر مستقل'), 'Independent stylist onboarding must be visible');
assert.ok(schema.includes("business_type TEXT NOT NULL DEFAULT 'salon'"), 'Existing salons must remain full salons by default');
assert.ok(worker.includes("status='completed'"), 'Completed bookings must be supported for reviews');
assert.ok(worker.includes('need(eligible'), 'Owners must not complete future appointments');
assert.ok(worker.includes("b.status='completed'"), 'Revenue must count completed services only');
assert.ok(worker.includes('await db.batch(statements)'), 'Order payment and entitlement grant must be atomic');
assert.ok(worker.includes("INSERT INTO subscriptions"), 'Subscription grant flow must be present');
assert.ok(schema.includes('subscriptions_order_unique'), 'Canonical schema must enforce one subscription grant per order');
assert.ok(atomicMigration.includes('subscriptions_order_unique'), 'Migration must enforce one subscription grant per order');
console.log('Ayeneh growth static checks: PASS');
console.log('Routes checked: ' + requiredRoutes.length + '; HTML/Worker sync: PASS; JS parse: PASS');

const scheduleMigration = readFileSync(new URL('../migrations/20261228_schedule_controls.sql', import.meta.url), 'utf8');
const scheduleUpdateGuard = readFileSync(new URL('../migrations/20261228_schedule_update_guard.sql', import.meta.url), 'utf8');
assert.ok(worker.includes("p=='/api/closures'"), 'Salon closure API must exist');
assert.ok(worker.includes('duration_minutes'), 'Service duration must be exposed and enforced');
assert.ok(worker.includes('start<b.hour*60+b.duration_minutes'), 'Availability must exclude overlapping booking durations');
assert.ok(worker.includes('c.hour===-1'), 'Full-day closures must block availability');
assert.ok(scheduleMigration.includes('BOOKING_OVERLAP'), 'Database trigger must prevent concurrent overlapping bookings');
assert.ok(scheduleMigration.includes('CLOSURE_BOOKING_CONFLICT'), 'Database trigger must protect existing bookings from closures');
assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS closures'), 'Canonical schema must include closures');
assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS durations'), 'Canonical schema must include durations');
assert.ok(scheduleMigration.includes('bookings_no_overlap_insert'), 'Schedule migration must enforce booking overlap');
assert.ok(scheduleMigration.includes('BOOKING_OUTSIDE_HOURS') && scheduleMigration.includes('bookings_no_overlap_insert'), 'New bookings must remain within salon hours');
assert.ok(scheduleUpdateGuard.includes('DROP TRIGGER IF EXISTS bookings_no_overlap_update'), 'Update guard migration must replace the older update trigger');
assert.ok(scheduleUpdateGuard.includes('CREATE TRIGGER bookings_no_overlap_update'), 'Update guard migration must recreate the update trigger');
assert.ok(scheduleUpdateGuard.includes('BOOKING_OUTSIDE_HOURS') && scheduleUpdateGuard.includes('BOOKING_OVERLAP') && scheduleUpdateGuard.includes('BOOKING_CLOSED'), 'Updated bookings must enforce hours, overlap, and closure rules');
assert.ok(schema.includes('DROP TRIGGER IF EXISTS bookings_no_overlap_update') && schema.includes('BOOKING_OUTSIDE_HOURS'), 'Canonical schema must contain the repaired update trigger');
assert.ok(scheduleMigration.includes('closures_no_existing_booking_insert'), 'Schedule migration must protect existing bookings');
console.log('Ayeneh schedule controls checks: PASS');

assert.ok(worker.includes("const auth=role=>{need(me,'ابتدا وارد شوید',401);need(!role||me.role==role,'دسترسی ندارید',403)}"), 'Role gate must require a session and exact role');
assert.ok(worker.includes("auth('customer');need(isDay(body.day))"), 'Only customers may create bookings');
assert.ok(worker.includes("WHERE s.owner_id=?"), 'Owner booking scope must be constrained to owned salons');
assert.ok(worker.includes("WHERE b.user_id=? ORDER BY b.day DESC,b.hour LIMIT 100"), 'Customer booking list must be scoped to the current user');
assert.ok(worker.includes("auth('admin');") && worker.includes("if(p=='/api/admin/orders')"), 'Admin order operations must require admin role');
assert.ok(worker.includes("auth('admin');if(m==='GET')return json((await q('SELECT id,slug,title"), 'Catalog administration must require admin role');
assert.ok(worker.includes("auth('customer');const booking=int(body.booking_id"), 'Only customers may submit reviews');
assert.ok(worker.includes("need(me.role==='owner','اشتراک سالن فقط برای حساب آرایشگر قابل خرید است',403)"), 'Salon subscriptions must be owner-only');
assert.ok(worker.includes("if(p=='/api/orders'&&m=='POST'){auth('owner');"), 'Only salon owners may create purchase orders');
assert.ok(worker.includes("if(p=='/api/account'){method('GET');auth('owner');"), 'Customer accounts must not expose subscription/order account APIs');
assert.ok(worker.includes("if(p=='/api/order-reference'){method('POST');auth('owner');"), 'Only salon owners may submit payment references');
assert.ok(worker.includes("const total=item.price_toman*qty"), 'Order totals must be calculated server-side');
assert.ok(worker.includes("await db.batch(statements)"), 'Payment and entitlement grant must remain atomic');
assert.ok(schema.includes('order_id INTEGER NOT NULL UNIQUE'), 'Entitlements must be unique per order');
console.log('Ayeneh role and commerce security assertions: PASS');

assert.ok(worker.includes("order.user_id,now,now,now,now,id"), 'Subscription activation must bind exactly six SQL parameters');
assert.ok(!worker.includes("order.user_id,now,now,now,now,now,id"), 'Subscription activation must not pass an extra SQL parameter');
const customerPanel = html.slice(html.indexOf("if(me.role==='customer')"), html.indexOf("if(me.role==='owner')"));
assert.ok(!customerPanel.includes("api('catalog')") && !customerPanel.includes("api('account')"), 'Customer panel must not load commerce or subscriptions');
assert.ok(!customerPanel.includes("['store','فروشگاه آیینه']") && !customerPanel.includes("['account','اشتراک و خریدها']"), 'Customer navigation must not expose store or subscription tabs');
assert.ok(customerPanel.includes("tab==='reviews'") && customerPanel.includes("tab==='support'"), 'Customer reviews and support must remain available');
assert.ok(customerPanel.includes("!['dashboard','salons','bookings','reviews','support'].includes(tab)"), 'Customer support tab must be reachable');
assert.ok(worker.includes("const incidentId=crypto.randomUUID()") && worker.includes("'کد پیگیری: '+incidentId"), 'Unexpected fulfillment failures must return a traceable incident ID');
console.log('Ayeneh subscription binding and customer UX checks: PASS');

assert.ok(worker.includes("const incidentId=crypto.randomUUID()") && worker.includes("'کد پیگیری: '+incidentId"), 'Unexpected fulfillment errors must include a traceable incident ID');
