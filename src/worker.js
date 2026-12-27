const json=(d,status=200,h={})=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...h}});
class Fail extends Error{constructor(s,m){super(m);this.status=s}}
async function rateLimit(q,req,path,max,windowMs){
  const ip=req.headers.get('cf-connecting-ip')||'unknown';
  const now=Date.now(),key=await sha(path+'|'+ip);
  await q('DELETE FROM request_limits WHERE window_start<?',now-30*864e5).run();
  const row=await q(`INSERT INTO request_limits(bucket_key,window_start,hits) VALUES(?,?,1)
    ON CONFLICT(bucket_key) DO UPDATE SET
      hits=CASE WHEN request_limits.window_start+?<=? THEN 1 ELSE request_limits.hits+1 END,
      window_start=CASE WHEN request_limits.window_start+?<=? THEN ? ELSE request_limits.window_start END
    RETURNING hits`,key,now,windowMs,now,windowMs,now,now).first();
  need(row&&row.hits<=max,'تعداد درخواست‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید',429);
}
const need=(c,m='ورودی نامعتبر است',s=400)=>{if(!c)throw new Fail(s,m)};
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const rand=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
async function pbkdf(pw,salt){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256));
}
const text=(v,max=60)=>{need(typeof v=='string'&&v.trim()&&v.trim().length<=max);return v.trim()};
const int=(v,a,b)=>{const n=Number(v);need(Number.isInteger(n)&&n>=a&&n<=b);return n};
// Iran time (UTC+3:30, no DST)
const tehran=()=>new Date(Date.now()+12600000).toISOString();
const isDay=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().startsWith(d);

export default{async fetch(req,env){
  try{return await route(req,env)}
  catch(e){if(e instanceof Fail)return json({error:e.message},e.status);console.error(e);return json({error:'خطای سرور'},500)}
}};

async function route(req,env){
  const url=new URL(req.url),p=url.pathname,m=req.method,db=env.DB;
  const q=(s,...a)=>db.prepare(s).bind(...a);
  let body={};
  if(m!='GET'){
    need(req.headers.get('origin')===url.origin,'درخواست غیرمجاز',403);
    body=await req.json().catch(()=>null);need(body&&typeof body=='object');
  }
  const token=(req.headers.get('cookie')||'').match(/(?:^|; )s=([a-f0-9]{64})/)?.[1];
  const me=token?await q('SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?',await sha(token),Date.now()).first():null;
  const auth=role=>{need(me,'ابتدا وارد شوید',401);need(!role||me.role==role,'دسترسی ندارید',403)};
  const method=expected=>need(m===expected,'روش درخواست پشتیبانی نمی‌شود',405);
  const cookie=(v,age)=>({'set-cookie':`s=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`});
  const login=async(u)=>{const t=rand();await q('INSERT INTO sessions VALUES(?,?,?)',await sha(t),u.id,Date.now()+7*864e5).run();return json({me:{name:u.name,role:u.role}},200,cookie(t,604800))};
  const audit=async(type,entity,id,details={})=>q('INSERT INTO audit_events(actor_id,actor_role,event_type,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)',me?.id||null,me?.role||'system',type,entity,id,JSON.stringify(details),Date.now()).run();

  if(p=='/api/register'){method('POST');await rateLimit(q,req,p,5,3600000);
    const phone=text(body.phone,11);need(/^09\d{9}$/.test(phone),'شماره موبایل نادرست است');
    need(typeof body.password=='string'&&body.password.length>=8&&body.password.length<=100,'رمز حداقل ۸ نویسه باشد');
    const role=body.role=='owner'?'owner':'customer',name=text(body.name),salt=rand();
    need(!await q('SELECT 1 FROM users WHERE phone=?',phone).first(),'این شماره قبلاً ثبت شده',409);
    const r=await q('INSERT INTO users(name,phone,salt,hash,role) VALUES(?,?,?,?,?)',name,phone,salt,await pbkdf(body.password,salt),role).run();await audit('account.registered','user',r.meta.last_row_id,{role});
    return login({id:r.meta.last_row_id,name,role});
  }
  if(p=='/api/login'){method('POST');await rateLimit(q,req,p,12,900000);
    const bad='شماره یا رمز نادرست است';
    const u=await q('SELECT * FROM users WHERE phone=?',text(body.phone,11)).first();
    need(u,bad,401);need(u.locked_until<Date.now(),'چند دقیقه دیگر امتحان کنید',429);
    if(await pbkdf(String(body.password).slice(0,100),u.salt)!==u.hash){
      await q('UPDATE users SET fails=CASE WHEN fails>=4 THEN 0 ELSE fails+1 END, locked_until=CASE WHEN fails>=4 THEN ? ELSE 0 END WHERE id=?',Date.now()+9e5,u.id).run();
      need(false,bad,401);
    }
    await q('UPDATE users SET fails=0 WHERE id=?',u.id).run();
    return login(u);
  }
  if(p=='/api/logout'){method('POST');if(token)await q('DELETE FROM sessions WHERE token=?',await sha(token)).run();return json({ok:1},200,cookie('',0))}
  if(p=='/api/me'){method('GET');return json({me:me&&{name:me.name,role:me.role}});}

  if(p=='/api/salons'){method('GET');
    const s=(await q('SELECT id,name,gender,city,area FROM salons WHERE approved=1 ORDER BY city,area').all()).results;
    const v=(await q('SELECT id,salon_id,name,price FROM services WHERE active=1').all()).results;
    return json(s.map(x=>({...x,services:v.filter(y=>y.salon_id==x.id)})));
  }
  if(p=='/api/slots'){method('GET');
    const day=url.searchParams.get('day');need(isDay(day));
    const s=await q('SELECT * FROM salons WHERE id=? AND approved=1',int(url.searchParams.get('salon'),1,1e12)).first();need(s,'سالن پیدا نشد',404);
    return json(await slots(q,s,day));
  }
  if(p=='/api/bookings'){need(m==='GET'||m==='POST','روش درخواست پشتیبانی نمی‌شود',405);}
  if(p=='/api/bookings'&&m=='POST'){
    auth('customer');need(isDay(body.day));
    const v=await q('SELECT v.id,v.salon_id FROM services v JOIN salons s ON s.id=v.salon_id WHERE v.id=? AND v.active=1 AND s.approved=1',int(body.service,1,1e12)).first();need(v,'خدمت پیدا نشد',404);
    const s=await q('SELECT * FROM salons WHERE id=?',v.salon_id).first();
    const hour=int(body.hour,0,23);need((await slots(q,s,body.day)).includes(hour),'این ساعت خالی نیست',409);
    const n=await q("SELECT COUNT(*) n FROM bookings WHERE user_id=? AND day>=? AND status IN('pending','confirmed')",me.id,tehran().slice(0,10)).first();
    need(n.n<3,'حداکثر ۳ نوبت فعال دارید',429);
    try{const created=await q('INSERT INTO bookings(salon_id,user_id,service_id,day,hour) VALUES(?,?,?,?,?)',s.id,me.id,v.id,body.day,hour).run();await audit('booking.created','booking',created.meta.last_row_id,{salon_id:s.id,service_id:v.id,day:body.day,hour})}
    catch(e){need(!/UNIQUE/.test(e.message),'این ساعت همین الان رزرو شد',409);throw e}
    return json({ok:1},201);
  }
  if(p=='/api/bookings'&&m=='GET'){
    auth();
    const base='SELECT b.id,b.day,b.hour,b.status,b.staff_id,v.name service,s.name salon,st.name staff';
    const from=' FROM bookings b JOIN services v ON v.id=b.service_id JOIN salons s ON s.id=b.salon_id LEFT JOIN salon_staff st ON st.id=b.staff_id';
    const r=me.role=='owner'
      ?await q(base+',u.name customer,u.phone'+from+' JOIN users u ON u.id=b.user_id WHERE s.owner_id=? ORDER BY b.day DESC,b.hour LIMIT 100',me.id).all()
      :await q(base+from+' WHERE b.user_id=? ORDER BY b.day DESC,b.hour LIMIT 100',me.id).all();
    return json(r.results);
  }
  if(p=='/api/booking-status'){method('POST');
    auth();const id=int(body.id,1,1e12);let r;
    if(me.role=='customer'){need(body.status=='cancelled');r=await q("UPDATE bookings SET status='cancelled' WHERE id=? AND user_id=? AND status IN('pending','confirmed')",id,me.id).run()}
    else{auth('owner');need(['confirmed','rejected','completed'].includes(body.status));if(body.status==='completed')r=await q("UPDATE bookings SET status='completed' WHERE id=? AND status='confirmed' AND salon_id IN(SELECT id FROM salons WHERE owner_id=?)",id,me.id).run();else r=await q("UPDATE bookings SET status=? WHERE id=? AND status='pending' AND salon_id IN(SELECT id FROM salons WHERE owner_id=?)",body.status,id,me.id).run()}
    need(r.meta.changes,'نوبت پیدا نشد',404);await audit('booking.status_changed','booking',id,{status:body.status});return json({ok:1});
  }
  if(p=='/api/my-salon'){need(m==='GET'||m==='POST','روش درخواست پشتیبانی نمی‌شود',405);
    auth('owner');
    const s=await q('SELECT * FROM salons WHERE owner_id=?',me.id).first();
    if(m=='GET')return json(s?{...s,services:(await q('SELECT id,name,price FROM services WHERE salon_id=? AND active=1',s.id).all()).results,staff:(await q('SELECT id,name,phone,specialty,active FROM salon_staff WHERE salon_id=? ORDER BY active DESC,id',s.id).all()).results}:null);
    const open=int(body.open_h,0,23),close=int(body.close_h,1,24);need(open<close,'ساعت کاری نادرست است');
    need(['آقایان','بانوان'].includes(body.gender));
    const a=[text(body.name),body.gender,text(body.city),text(body.area),open,close];
    // تغییر هویت سالن نیاز به تأیید دوباره دارد
    const same=s&&s.name==a[0]&&s.gender==a[1]&&s.city==a[2]&&s.area==a[3];
    if(s)await q('UPDATE salons SET name=?,gender=?,city=?,area=?,open_h=?,close_h=?,approved=? WHERE id=?',...a,same?s.approved:0,s.id).run();
    else await q('INSERT INTO salons(name,gender,city,area,open_h,close_h,owner_id) VALUES(?,?,?,?,?,?,?)',...a,me.id).run();
    await audit('salon.profile_updated','salon',s?.id||null);return json({ok:1});
  }
  if(p=='/api/services'){method('POST');
    auth('owner');const s=await q('SELECT id FROM salons WHERE owner_id=?',me.id).first();need(s,'اول سالن را ثبت کنید');
    if(body.remove)await q('UPDATE services SET active=0 WHERE id=? AND salon_id=?',int(body.remove,1,1e12),s.id).run();
    else await q('INSERT INTO services(salon_id,name,price) VALUES(?,?,?)',s.id,text(body.name),int(body.price,0,1e9)).run();
    return json({ok:1});
  }
  if(p=='/api/catalog'){method('GET');return json((await q('SELECT id,slug,title,description,category,item_type,price_toman,billing_period,billing_unit,duration_days FROM catalog_items WHERE active=1 ORDER BY sort_order,id').all()).results);}
  if(p=='/api/account'){method('GET');auth();const [orders,subs,entitlements]=await Promise.all([
    q('SELECT id,item_title,item_type,quantity,total_toman,status,created_at,paid_at FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 30',me.id).all(),
    q("SELECT id,plan_title,price_toman,status,starts_at,ends_at FROM subscriptions WHERE user_id=? ORDER BY created_at DESC LIMIT 10",me.id).all(),
    q("SELECT id,title,status,granted_at,expires_at,content_text FROM entitlements WHERE user_id=? ORDER BY granted_at DESC LIMIT 30",me.id).all()
  ]);return json({orders:orders.results,subscriptions:subs.results.map(x=>({...x,status:x.ends_at<=Date.now()?'expired':x.status})),entitlements:entitlements.results.map(x=>({...x,status:x.expires_at&&x.expires_at<=Date.now()?'expired':x.status}))});}
  if(p=='/api/order-reference'){method('POST');auth();const id=int(body.id,1,1e12),reference=text(body.payment_reference,100);const r=await q("UPDATE orders SET payment_reference=? WHERE id=? AND user_id=? AND status='pending'",reference,id,me.id).run();need(r.meta.changes,'سفارش در انتظار پرداخت پیدا نشد',404);await audit('order.payment_reference_added','order',id);return json({ok:1});}
  if(p=='/api/orders'&&m=='POST'){auth();const item=await q('SELECT * FROM catalog_items WHERE id=? AND active=1',int(body.item_id,1,1e12)).first();need(item,'محصول در دسترس نیست',404);const qty=int(body.quantity||1,1,20);if(item.item_type==='subscription')need(qty===1,'اشتراک ماهانه به‌ازای هر کاربر جداگانه خریداری می‌شود');const total=item.price_toman*qty;need(Number.isSafeInteger(total)&&total<=2e9,'مبلغ سفارش نامعتبر است');const now=Date.now();const r=await q('INSERT INTO orders(user_id,item_id,item_title,item_type,quantity,unit_price_toman,total_toman,status,payment_method,created_at) VALUES(?,?,?,?,?,?,?,\'pending\',\'manual\',?)',me.id,item.id,item.title,item.item_type,qty,item.price_toman,total,now).run();await audit('order.created','order',r.meta.last_row_id,{item_id:item.id,total_toman:total});return json({ok:1,order_id:r.meta.last_row_id,status:'pending',total_toman:total},201);}
  if(p=='/api/team'){auth('owner');const salon=await q('SELECT id FROM salons WHERE owner_id=?',me.id).first();need(salon,'ابتدا اطلاعات سالن را ثبت کنید');if(m==='GET')return json((await q('SELECT id,name,phone,specialty,active FROM salon_staff WHERE salon_id=? ORDER BY active DESC,id',salon.id).all()).results);method('POST');if(body.remove){const id=int(body.remove,1,1e12);const r=await q('UPDATE salon_staff SET active=0 WHERE id=? AND salon_id=?',id,salon.id).run();need(r.meta.changes,'عضو تیم پیدا نشد',404);await audit('team.member_deactivated','staff',id);return json({ok:1});}const count=await q('SELECT COUNT(*) n FROM salon_staff WHERE salon_id=? AND active=1',salon.id).first();need(count.n<12,'حداکثر ۱۲ عضو فعال برای هر سالن مجاز است',429);const r=await q('INSERT INTO salon_staff(salon_id,name,phone,specialty,created_at) VALUES(?,?,?,?,?)',salon.id,text(body.name,80),body.phone?text(body.phone,20):null,body.specialty?text(body.specialty,80):'',Date.now()).run();await audit('team.member_created','staff',r.meta.last_row_id);return json({ok:1,id:r.meta.last_row_id},201);}
  if(p=='/api/booking-assign'){method('POST');auth('owner');const salon=await q('SELECT id FROM salons WHERE owner_id=?',me.id).first();need(salon,'سالن پیدا نشد',404);const booking=int(body.booking_id,1,1e12),staff=body.staff_id?int(body.staff_id,1,1e12):null;if(staff)need(await q('SELECT id FROM salon_staff WHERE id=? AND salon_id=? AND active=1',staff,salon.id).first(),'آرایشگر فعال پیدا نشد',404);const r=await q('UPDATE bookings SET staff_id=? WHERE id=? AND salon_id=?',staff,booking,salon.id).run();need(r.meta.changes,'نوبت پیدا نشد',404);await audit('booking.staff_assigned','booking',booking,{staff_id:staff});return json({ok:1});}
  if(p=='/api/owner/reports'){method('GET');auth('owner');const salon=await q('SELECT id FROM salons WHERE owner_id=?',me.id).first();need(salon,'سالن پیدا نشد',404);const [all,pending,confirmed,cancelled,revenue,team,rating]=await Promise.all([
    q('SELECT COUNT(*) n FROM bookings WHERE salon_id=?',salon.id).first(),q("SELECT COUNT(*) n FROM bookings WHERE salon_id=? AND status='pending'",salon.id).first(),q("SELECT COUNT(*) n FROM bookings WHERE salon_id=? AND status='confirmed'",salon.id).first(),q("SELECT COUNT(*) n FROM bookings WHERE salon_id=? AND status='cancelled'",salon.id).first(),q("SELECT COALESCE(SUM(v.price),0) n FROM bookings b JOIN services v ON v.id=b.service_id WHERE b.salon_id=? AND b.status='confirmed'",salon.id).first(),q('SELECT COUNT(*) n FROM salon_staff WHERE salon_id=? AND active=1',salon.id).first(),q("SELECT COUNT(*) n,COALESCE(AVG(rating),0) avg FROM reviews WHERE salon_id=? AND status='published'",salon.id).first()
  ]);const byService=(await q("SELECT v.name,COUNT(*) bookings,COALESCE(SUM(CASE WHEN b.status='confirmed' THEN v.price ELSE 0 END),0) revenue FROM bookings b JOIN services v ON v.id=b.service_id WHERE b.salon_id=? GROUP BY v.id,v.name ORDER BY bookings DESC LIMIT 10",salon.id).all()).results;return json({stats:{total:all.n,pending:pending.n,confirmed:confirmed.n,cancelled:cancelled.n,confirmed_revenue_toman:revenue.n,active_staff:team.n,published_reviews:rating.n,average_rating:Math.round(rating.avg*10)/10},by_service:byService});}
  if(p=='/api/reviews'){
    method('GET');auth();
    if(url.searchParams.get('mine')==='1')return json((await q('SELECT r.id,r.booking_id,r.salon_id,r.rating,r.comment,r.status,r.created_at,s.name salon FROM reviews r JOIN salons s ON s.id=r.salon_id WHERE r.user_id=? ORDER BY r.created_at DESC LIMIT 50',me.id).all()).results);
    if(me.role==='owner'){const salon=await q('SELECT id FROM salons WHERE owner_id=?',me.id).first();need(salon,'سالن پیدا نشد',404);return json((await q("SELECT r.id,r.rating,r.comment,r.created_at,u.name customer FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.salon_id=? AND r.status='published' ORDER BY r.created_at DESC LIMIT 100",salon.id).all()).results);}
    const salonId=url.searchParams.get('salon');need(salonId,'شناسه سالن لازم است');return json((await q("SELECT r.id,r.rating,r.comment,r.created_at,u.name customer FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.salon_id=? AND r.status='published' ORDER BY r.created_at DESC LIMIT 50",int(salonId,1,1e12)).all()).results);
  }
  if(p=='/api/reviews/create'){
    method('POST');auth('customer');const booking=int(body.booking_id,1,1e12),rating=int(body.rating,1,5),comment=body.comment?text(body.comment,1000):'';
    const b=await q("SELECT id,salon_id FROM bookings WHERE id=? AND user_id=? AND status='completed'",booking,me.id).first();need(b,'فقط پس از تکمیل خدمت می‌توانید امتیاز ثبت کنید',409);
    try{const r=await q("INSERT INTO reviews(booking_id,user_id,salon_id,rating,comment,status,created_at,updated_at) VALUES(?,?,?,?,?,'pending',?,?)",booking,me.id,b.salon_id,rating,comment,Date.now(),Date.now()).run();await audit('review.submitted','review',r.meta.last_row_id,{booking_id:booking,rating});return json({ok:1},201)}catch(e){need(!/UNIQUE/.test(e.message),'برای این نوبت قبلاً نظر ثبت شده است',409);throw e}
  }
  if(p=='/api/feedback'){auth();if(m==='POST'){const category=text(body.category,60),message=text(body.message,2000);const r=await q("INSERT INTO feedback(user_id,category,message,status,created_at,updated_at) VALUES(?,?,?,'open',?,?)",me.id,category,message,Date.now(),Date.now()).run();await audit('feedback.submitted','feedback',r.meta.last_row_id,{category});return json({ok:1,id:r.meta.last_row_id},201)}method('GET');auth('admin');return json((await q('SELECT f.id,f.user_id,u.name customer,u.phone,f.category,f.message,f.status,f.admin_reply,f.created_at FROM feedback f JOIN users u ON u.id=f.user_id ORDER BY f.created_at DESC LIMIT 100').all()).results);}
  if(p=='/api/admin/reviews'){auth('admin');if(m==='GET')return json((await q('SELECT r.id,r.booking_id,r.rating,r.comment,r.status,r.created_at,u.name customer,s.name salon FROM reviews r JOIN users u ON u.id=r.user_id JOIN salons s ON s.id=r.salon_id ORDER BY r.created_at DESC LIMIT 100').all()).results);method('POST');const id=int(body.id,1,1e12),status=body.status;need(['published','hidden'].includes(status));const r=await q('UPDATE reviews SET status=?,updated_at=? WHERE id=?',status,Date.now(),id).run();need(r.meta.changes,'نظر پیدا نشد',404);await audit('review.moderated','review',id,{status});return json({ok:1});}
  if(p=='/api/admin/feedback'){auth('admin');method('POST');const id=int(body.id,1,1e12),reply=body.admin_reply?text(body.admin_reply,2000):'';const status=body.status==='closed'?'closed':'open';const r=await q('UPDATE feedback SET admin_reply=?,status=?,updated_at=? WHERE id=?',reply,status,Date.now(),id).run();need(r.meta.changes,'بازخورد پیدا نشد',404);await audit('feedback.responded','feedback',id,{status});return json({ok:1});}
  if(p=='/api/admin/reports'){method('GET');auth('admin');const [orders,paid,paidCount,pending,subscribers,activeSubs,events]=await Promise.all([
    q('SELECT COUNT(*) n FROM orders').first(),q("SELECT COALESCE(SUM(total_toman),0) n FROM orders WHERE status='paid'").first(),q("SELECT COUNT(*) n FROM orders WHERE status='paid'").first(),q("SELECT COUNT(*) n FROM orders WHERE status='pending'").first(),q('SELECT COUNT(DISTINCT user_id) n FROM subscriptions').first(),q("SELECT COUNT(*) n FROM subscriptions WHERE status='active' AND ends_at>?",Date.now()).first(),q('SELECT COUNT(*) n FROM audit_events').first()
  ]);const sales=(await q("SELECT item_type,COUNT(*) orders,COALESCE(SUM(total_toman),0) total_toman FROM orders WHERE status='paid' GROUP BY item_type ORDER BY total_toman DESC").all()).results;return json({stats:{orders:orders.n,paid_orders:paidCount.n,paid_toman:paid.n,pending_orders:pending.n,subscribers:subscribers.n,active_subscriptions:activeSubs.n,audit_events:events.n},sales});}
  if(p=='/api/admin/audit'){method('GET');auth('admin');return json((await q('SELECT id,actor_id,actor_role,event_type,entity_type,entity_id,details_json,created_at FROM audit_events ORDER BY created_at DESC LIMIT 100').all()).results);}
  if(p=='/api/admin/orders'){auth('admin');if(m==='GET')return json((await q('SELECT o.id,o.user_id,u.name customer,u.phone,o.item_title,o.item_type,o.quantity,o.total_toman,o.status,o.payment_reference,o.created_at FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.created_at DESC LIMIT 100').all()).results);method('POST');const id=int(body.id,1,1e12),status=body.status;need(['paid','cancelled'].includes(status),'وضعیت سفارش نامعتبر است');const order=await q('SELECT * FROM orders WHERE id=?',id).first();need(order,'سفارش پیدا نشد',404);need(order.status==='pending','این سفارش قبلاً پردازش شده است',409);const now=Date.now();const changed=await q("UPDATE orders SET status=?,paid_at=? WHERE id=? AND status='pending' RETURNING id",status,status==='paid'?now:null,id).first();need(changed,'این سفارش هم‌زمان پردازش شده است',409);if(status==='paid'){const item=await q('SELECT * FROM catalog_items WHERE id=?',order.item_id).first();if(order.item_type==='subscription'){const previous=await q("SELECT MAX(ends_at) ends_at FROM subscriptions WHERE user_id=? AND status='active' AND ends_at>?",order.user_id,now).first();const starts=Math.max(now,previous?.ends_at||now);const duration=(item?.duration_days||30)*864e5;await q("INSERT INTO subscriptions(user_id,item_id,order_id,plan_title,price_toman,status,starts_at,ends_at,created_at) VALUES(?,?,?,?,?,'active',?,?,?)",order.user_id,order.item_id,order.id,order.item_title,order.total_toman,starts,starts+duration,now).run();}else{await q('INSERT INTO entitlements(user_id,item_id,order_id,title,content_text,status,granted_at,expires_at) VALUES(?,?,?,?,?,\'active\',?,?)',order.user_id,order.item_id,order.id,order.item_title,item?.content_text||'',now,item?.duration_days?now+item.duration_days*864e5:null).run();}}await audit('order.status_changed','order',id,{status});return json({ok:1,status});}
  if(p=='/api/admin/catalog'){auth('admin');if(m==='GET')return json((await q('SELECT id,slug,title,description,category,item_type,price_toman,billing_period,billing_unit,duration_days,active FROM catalog_items ORDER BY sort_order,id').all()).results);method('POST');if(body.id){const id=int(body.id,1,1e12);const active=body.active===false||body.active===0?0:1;const price=body.price_toman===undefined?null:int(body.price_toman,0,2e9);const r=await q('UPDATE catalog_items SET active=?,price_toman=COALESCE(?,price_toman) WHERE id=?',active,price,id).run();need(r.meta.changes,'محصول پیدا نشد',404);await audit('catalog.item_updated','catalog_item',id,{active,price_toman:price});return json({ok:1});}const slug=text(body.slug,80).toLowerCase().replace(/[^a-z0-9-]/g,'-');const title=text(body.title,100),category=text(body.category,60),type=body.item_type;need(['subscription','digital','promotion','service'].includes(type),'نوع محصول نامعتبر است');const period=body.billing_period==='monthly'?'monthly':'one_time';const price=int(body.price_toman,0,2e9);const r=await q('INSERT INTO catalog_items(slug,title,description,category,item_type,price_toman,billing_period,billing_unit,duration_days,content_text,active,sort_order,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,100,?)',slug,title,body.description?text(body.description,500):'',category,type,price,period,period==='monthly'?'per_user':'one_time',int(body.duration_days||0,0,3650),body.content_text?text(body.content_text,5000):'',Date.now()).run();await audit('catalog.item_created','catalog_item',r.meta.last_row_id);return json({ok:1,id:r.meta.last_row_id},201);}
  if(p=='/api/admin/overview'){
    method('GET');auth('admin');
    const [users,userCount,salons,bookings,pending,confirmed,cancelled,rejected]=await Promise.all([
      q('SELECT id,name,phone,role FROM users ORDER BY id DESC LIMIT 100').all(),
      q('SELECT COUNT(*) n FROM users').first(),
      q('SELECT COUNT(*) n FROM salons').first(),
      q('SELECT COUNT(*) n FROM bookings').first(),
      q("SELECT COUNT(*) n FROM bookings WHERE status='pending'").first(),
      q("SELECT COUNT(*) n FROM bookings WHERE status='confirmed'").first(),
      q("SELECT COUNT(*) n FROM bookings WHERE status='cancelled'").first(),
      q("SELECT COUNT(*) n FROM bookings WHERE status='rejected'").first()
    ]);
    const recent=(await q("SELECT b.id,b.day,b.hour,b.status,u.name customer,u.phone,s.name salon,v.name service FROM bookings b JOIN users u ON u.id=b.user_id JOIN salons s ON s.id=b.salon_id JOIN services v ON v.id=b.service_id ORDER BY b.day DESC,b.hour DESC LIMIT 50").all()).results;
    return json({stats:{users:userCount.n,salons:salons.n,bookings:bookings.n,pending:pending.n,confirmed:confirmed.n,cancelled:cancelled.n,rejected:rejected.n},users:users.results,recent});
  }
  if(p=='/api/admin/salons'){need(m==='GET'||m==='POST','روش درخواست پشتیبانی نمی‌شود',405);
    auth('admin');
    if(m=='GET')return json((await q('SELECT s.id,s.name,s.gender,s.city,s.area,s.approved,u.phone FROM salons s JOIN users u ON u.id=s.owner_id ORDER BY s.approved,s.id').all()).results);
    need(body.approved===true||body.approved===false||body.approved===0||body.approved===1,'وضعیت تأیید نامعتبر است');
    const salonId=int(body.id,1,1e12);const r=await q('UPDATE salons SET approved=? WHERE id=?',body.approved?1:0,salonId).run();
    need(r.meta.changes,'سالن پیدا نشد',404);await audit('salon.approval_changed','salon',salonId,{approved:!!body.approved});return json({ok:1});
  }
  return json({error:'پیدا نشد'},404);
}
async function slots(q,s,day){
  const now=tehran(),today=now.slice(0,10),h=+now.slice(11,13);
  if(day<today||Date.parse(day)-Date.parse(today)>30*864e5)return[];
  const taken=(await q("SELECT hour FROM bookings WHERE salon_id=? AND day=? AND status IN('pending','confirmed')",s.id,day).all()).results.map(x=>x.hour);
  const out=[];for(let i=s.open_h;i<s.close_h;i++)if(!taken.includes(i)&&(day>today||i>h))out.push(i);
  return out;
}
