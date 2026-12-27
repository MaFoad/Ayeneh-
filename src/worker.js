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
async function sendOtp(phone,code,env){
  const key=env.KAVENEGAR_API_KEY,template=env.KAVENEGAR_VERIFY_TEMPLATE;
  need(typeof key==='string'&&key.length>10&&typeof template==='string'&&template.length>0,
    'سرویس پیامک هنوز پیکربندی نشده است',503);
  const params=new URLSearchParams({receptor:phone,template,token:code,type:'sms'});
  const response=await fetch('https://api.kavenegar.com/v1/'+encodeURIComponent(key)+'/verify/lookup.json?'+params,{method:'GET',signal:AbortSignal.timeout(10000)});
  const data=await response.json().catch(()=>null);
  need(response.ok&&data?.return?.status===200,'ارسال کد تأیید انجام نشد؛ کمی بعد دوباره تلاش کنید',502);
}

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

  if(p=='/api/register/start'){method('POST');await rateLimit(q,req,p,5,3600000);
    const phone=text(body.phone,11);need(/^09\d{9}$/.test(phone),'شماره موبایل نادرست است');
    need(typeof body.password=='string'&&body.password.length>=8&&body.password.length<=100,'رمز حداقل ۸ نویسه باشد');
    const role=body.role=='owner'?'owner':'customer',name=text(body.name),now=Date.now();
    need(!await q('SELECT 1 FROM users WHERE phone=?',phone).first(),'این شماره قبلاً ثبت شده',409);
    await q('DELETE FROM registration_otps WHERE expires<=?',now).run();
    const salt=rand(),code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
    const otpSalt=rand(),passwordHash=await pbkdf(body.password,salt),otpHash=await sha(otpSalt+'|'+code);
    // Atomic per-phone cooldown: only one concurrent request can replace/send an OTP.
    const saved=await q(`INSERT INTO registration_otps(phone,name,role,password_salt,password_hash,otp_salt,otp_hash,expires,attempts,last_sent)
      VALUES(?,?,?,?,?,?,?,?,0,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name,role=excluded.role,
      password_salt=excluded.password_salt,password_hash=excluded.password_hash,otp_salt=excluded.otp_salt,
      otp_hash=excluded.otp_hash,expires=excluded.expires,attempts=0,last_sent=excluded.last_sent
      WHERE registration_otps.last_sent<=? RETURNING phone`,
      phone,name,role,salt,passwordHash,otpSalt,otpHash,now+300000,now,now-60000).first();
    need(saved,'برای دریافت کد جدید یک دقیقه صبر کنید',429);
    // Persist first so a delivered SMS can never contain an unstored/unverifiable code.
    try{await sendOtp(phone,code,env)}
    catch(e){
      await q('DELETE FROM registration_otps WHERE phone=? AND otp_hash=?',phone,otpHash).run();
      if(e instanceof Fail)throw e;
      throw new Fail(502,'ارتباط با سرویس پیامک برقرار نشد؛ کمی بعد دوباره تلاش کنید');
    }
    return json({pending:true,message:'کد تأیید ارسال شد'},200);
  }
  if(p=='/api/register/verify'){method('POST');await rateLimit(q,req,p,10,900000);
    const phone=text(body.phone,11),code=text(body.code,6);need(/^09\d{9}$/.test(phone)&&/^\d{6}$/.test(code),'اطلاعات تأیید نامعتبر است');
    const pending=await q('SELECT * FROM registration_otps WHERE phone=?',phone).first();
    need(pending&&pending.expires>Date.now(),'کد منقضی شده است؛ دوباره درخواست کد کنید',410);
    need(pending.attempts<5,'تعداد تلاش بیش از حد مجاز است؛ دوباره کد درخواست کنید',429);
    if(await sha(pending.otp_salt+'|'+code)!==pending.otp_hash){
      const attempt=await q('UPDATE registration_otps SET attempts=attempts+1 WHERE phone=? AND attempts<5 AND expires>? RETURNING attempts',phone,Date.now()).first();
      need(attempt,'تعداد تلاش بیش از حد مجاز است؛ دوباره کد درخواست کنید',429);
      need(false,'کد تأیید نادرست است',400);
    }
    need(!await q('SELECT 1 FROM users WHERE phone=?',phone).first(),'این شماره قبلاً ثبت شده',409);
    const result=await q('INSERT INTO users(name,phone,salt,hash,role) VALUES(?,?,?,?,?)',
      pending.name,phone,pending.password_salt,pending.password_hash,pending.role).run();
    await q('DELETE FROM registration_otps WHERE phone=?',phone).run();
    return login({id:result.meta.last_row_id,name:pending.name,role:pending.role});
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
    try{await q('INSERT INTO bookings(salon_id,user_id,service_id,day,hour) VALUES(?,?,?,?,?)',s.id,me.id,v.id,body.day,hour).run()}
    catch(e){need(!/UNIQUE/.test(e.message),'این ساعت همین الان رزرو شد',409);throw e}
    return json({ok:1},201);
  }
  if(p=='/api/bookings'&&m=='GET'){
    auth();
    const base='SELECT b.id,b.day,b.hour,b.status,v.name service,s.name salon';
    const from=' FROM bookings b JOIN services v ON v.id=b.service_id JOIN salons s ON s.id=b.salon_id';
    const r=me.role=='owner'
      ?await q(base+',u.name customer,u.phone'+from+' JOIN users u ON u.id=b.user_id WHERE s.owner_id=? ORDER BY b.day DESC,b.hour LIMIT 100',me.id).all()
      :await q(base+from+' WHERE b.user_id=? ORDER BY b.day DESC,b.hour LIMIT 100',me.id).all();
    return json(r.results);
  }
  if(p=='/api/booking-status'){method('POST');
    auth();const id=int(body.id,1,1e12);let r;
    if(me.role=='customer'){need(body.status=='cancelled');r=await q("UPDATE bookings SET status='cancelled' WHERE id=? AND user_id=? AND status IN('pending','confirmed')",id,me.id).run()}
    else{auth('owner');need(['confirmed','rejected'].includes(body.status));r=await q("UPDATE bookings SET status=? WHERE id=? AND status='pending' AND salon_id IN(SELECT id FROM salons WHERE owner_id=?)",body.status,id,me.id).run()}
    need(r.meta.changes,'نوبت پیدا نشد',404);return json({ok:1});
  }
  if(p=='/api/my-salon'){need(m==='GET'||m==='POST','روش درخواست پشتیبانی نمی‌شود',405);
    auth('owner');
    const s=await q('SELECT * FROM salons WHERE owner_id=?',me.id).first();
    if(m=='GET')return json(s?{...s,services:(await q('SELECT id,name,price FROM services WHERE salon_id=? AND active=1',s.id).all()).results}:null);
    const open=int(body.open_h,0,23),close=int(body.close_h,1,24);need(open<close,'ساعت کاری نادرست است');
    need(['آقایان','بانوان'].includes(body.gender));
    const a=[text(body.name),body.gender,text(body.city),text(body.area),open,close];
    // تغییر هویت سالن نیاز به تأیید دوباره دارد
    const same=s&&s.name==a[0]&&s.gender==a[1]&&s.city==a[2]&&s.area==a[3];
    if(s)await q('UPDATE salons SET name=?,gender=?,city=?,area=?,open_h=?,close_h=?,approved=? WHERE id=?',...a,same?s.approved:0,s.id).run();
    else await q('INSERT INTO salons(name,gender,city,area,open_h,close_h,owner_id) VALUES(?,?,?,?,?,?,?)',...a,me.id).run();
    return json({ok:1});
  }
  if(p=='/api/services'){method('POST');
    auth('owner');const s=await q('SELECT id FROM salons WHERE owner_id=?',me.id).first();need(s,'اول سالن را ثبت کنید');
    if(body.remove)await q('UPDATE services SET active=0 WHERE id=? AND salon_id=?',int(body.remove,1,1e12),s.id).run();
    else await q('INSERT INTO services(salon_id,name,price) VALUES(?,?,?)',s.id,text(body.name),int(body.price,0,1e9)).run();
    return json({ok:1});
  }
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
    const r=await q('UPDATE salons SET approved=? WHERE id=?',body.approved?1:0,int(body.id,1,1e12)).run();
    need(r.meta.changes,'سالن پیدا نشد',404);return json({ok:1});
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
