export interface Env {
  DB:D1Database;
  ASSETS:Fetcher;
  ADMIN_ID?:string;
  ADMIN_PASSWORD?:string;
  SESSION_SECRET?:string;
}
const enc=new TextEncoder(),dec=new TextDecoder();
const SESSION_COOKIE="__Host-game_archive_session";
const SESSION_SECONDS=28800, WINDOW_SECONDS=900, MAX_ATTEMPTS=5;
const now=()=>Math.floor(Date.now()/1000);
function b64url(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");}
function unb64(value:string){return Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")+"=".repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));}
async function hmacKey(secret:string){return crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);}
async function signature(message:string,secret:string){return new Uint8Array(await crypto.subtle.sign("HMAC",await hmacKey(secret),enc.encode(message)));}
async function credentialTag(env:Env){return b64url(await signature(JSON.stringify(["credential",env.ADMIN_ID,env.ADMIN_PASSWORD]),env.SESSION_SECRET!));}
async function signSession(env:Env){
  const payload=b64url(enc.encode(JSON.stringify({purpose:"admin",tag:await credentialTag(env),exp:now()+SESSION_SECONDS})));
  return payload+"."+b64url(await signature(payload,env.SESSION_SECRET!));
}
async function verifySession(token:string|undefined,env:Env){
  if(!token||token.length>2048)return false;
  try{
    const parts=token.split(".");
    if(parts.length!==2)return false;
    const [payload,sig]=parts;
    const bytes=unb64(sig);
    if(!(await crypto.subtle.verify("HMAC",await hmacKey(env.SESSION_SECRET!),bytes.buffer as ArrayBuffer,enc.encode(payload))))return false;
    const value=JSON.parse(dec.decode(unb64(payload)));
    return Boolean(value?.purpose==="admin"&&Number.isInteger(value.exp)&&value.exp>now()&&value.tag===await credentialTag(env));
  }catch{return false;}
}
function getCookie(req:Request,name:string){
  const parts=(req.headers.get("Cookie")||"").split(";").map(v=>v.trim()).filter(v=>v.startsWith(name+"="));
  return parts.length===1?parts[0].slice(name.length+1):undefined;
}
function cookie(value:string,age:number){return SESSION_COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;}
function reply(value:unknown,status=200,extra:Record<string,string>={}){
  return Response.json(value,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",...extra}});
}
export function configured(env:Env){
  return Boolean(env.ADMIN_ID&&env.ADMIN_ID.length<=80&&env.ADMIN_PASSWORD&&env.ADMIN_PASSWORD.length>=12&&env.ADMIN_PASSWORD.length<=256&&env.SESSION_SECRET&&env.SESSION_SECRET.length>=32);
}
function secureRequest(req:Request){
  const u=new URL(req.url);
  return u.protocol==="https:"||u.hostname==="127.0.0.1"||u.hostname==="localhost";
}
export async function isAdmin(req:Request,env:Env){
  return configured(env)&&secureRequest(req)&&await verifySession(getCookie(req,SESSION_COOKIE),env);
}
async function boundedJSON(req:Request){
  if(!req.headers.get("content-type")?.includes("application/json")||Number(req.headers.get("content-length")||0)>2048)throw Error("invalid body");
  const reader=req.body?.getReader();
  if(!reader)throw Error("empty body");
  let total=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;if(value){total+=value.byteLength;if(total>2048){await reader.cancel();throw Error("too large");}chunks.push(value);}}
  const all=new Uint8Array(total);let i=0;for(const c of chunks){all.set(c,i);i+=c.byteLength;}
  return JSON.parse(dec.decode(all));
}
async function reserveAttempt(req:Request,env:Env){
  // Cloudflare sets the connecting IP. Keep only an HMAC of it, not the raw address.
  const key=b64url(await signature("login-ip:"+ (req.headers.get("CF-Connecting-IP")||"unknown"),env.SESSION_SECRET!));
  const window=Math.floor(now()/WINDOW_SECONDS)*WINDOW_SECONDS;
  // Existing D1 database is reused; initialize this rate-limit table automatically.
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS login_attempts (bucket TEXT NOT NULL,window_start INTEGER NOT NULL,attempts INTEGER NOT NULL,PRIMARY KEY(bucket,window_start))").run();
  await env.DB.prepare("DELETE FROM login_attempts WHERE window_start < ?").bind(window-86400).run();
  const row=await env.DB.prepare("INSERT INTO login_attempts(bucket,window_start,attempts) VALUES(?,?,1) ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=attempts+1 WHERE attempts < ? RETURNING attempts").bind(key,window,MAX_ATTEMPTS).first<{attempts:number}>();
  return {allowed:!!row,key,window,wait:window+WINDOW_SECONDS-now()};
}
export async function auth(req:Request,env:Env){
  const url=new URL(req.url);
  if(req.method!=="POST")return reply({error:"Method not allowed"},405,{Allow:"POST"});
  if(!secureRequest(req)||req.headers.get("Origin")!==url.origin)return reply({error:"不正なアクセスです。"},403);
  if(url.pathname==="/auth/logout"){
    return new Response(null,{status:303,headers:{Location:"/","Set-Cookie":cookie("",0),"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  }
  if(url.pathname!=="/auth/login")return reply({error:"Not found"},404);
  if(!configured(env))return reply({error:"管理者認証の設定が完了していません。"},503);
  let input:any;
  try{input=await boundedJSON(req);}catch{return reply({error:"入力内容を確認してください。"},400);}
  if(typeof input?.id!=="string"||typeof input?.password!=="string"||input.id.length>80||input.password.length>256)return reply({error:"入力内容を確認してください。"},400);
  const attempt=await reserveAttempt(req,env);
  if(!attempt.allowed)return reply({error:"ログイン試行回数が上限に達しました。時間をおいて再度お試しください。"},429,{"Retry-After":String(attempt.wait)});
  const expected=await signature(JSON.stringify(["credential",env.ADMIN_ID,env.ADMIN_PASSWORD]),env.SESSION_SECRET!);
  const valid=await crypto.subtle.verify("HMAC",await hmacKey(env.SESSION_SECRET!),expected.buffer as ArrayBuffer,enc.encode(JSON.stringify(["credential",input.id,input.password])));
  if(!valid)return reply({error:"ログインIDまたはパスワードが違います。"},401);
  await env.DB.prepare("DELETE FROM login_attempts WHERE bucket=? AND window_start=?").bind(attempt.key,attempt.window).run();
  return reply({ok:true},200,{"Set-Cookie":cookie(await signSession(env),SESSION_SECONDS)});
}
