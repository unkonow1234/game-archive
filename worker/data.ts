import { defaults, type SiteData, type Stats, statuses, devices, validExternalUrl, validImage,isLaunchable } from "../lib/archive";
import type {Env} from "./auth";
export async function readData(env:Env):Promise<{data:SiteData;revision:number}>{
  const row=await env.DB.prepare("SELECT data,revision FROM content WHERE key='site'").first<{data:string;revision:number}>();
  return row?{data:JSON.parse(row.data),revision:row.revision}:{data:defaults,revision:0};
}
export async function readStats(env:Env):Promise<Stats>{
  return (await env.DB.prepare("SELECT day,kind,game_id,total FROM analytics ORDER BY day DESC").all<Stats[number]>()).results;
}
export function publicData(data:SiteData):SiteData{
  return {...data,games:data.games.map(g=>({...g,url:isLaunchable(g)?g.url:""}))};
}
const plain=(x:unknown,max:number):x is string=>typeof x==="string"&&x.length<=max;
export function validateData(d:any):d is SiteData{
  if(!d||!Array.isArray(d.games)||d.games.length>300||!Array.isArray(d.diary)||!Array.isArray(d.devlog)||!d.settings)return false;
  const s=d.settings;
  if(!plain(s.name,80)||!s.name.trim()||!plain(s.subtitle,200)||!plain(s.about,6000))return false;
  const seen=new Set();
  for(const g of d.games){
    if(!g||!plain(g.id,100)||!g.id||seen.has(g.id)||!plain(g.title,120)||!g.title.trim()||!plain(g.url,2000)||!plain(g.thumbnail,2000)||!validImage(g.thumbnail)||!plain(g.description,4000)||!plain(g.genre,80)||!statuses.includes(g.status)||!devices.includes(g.device)||!plain(g.releaseDate,10)||(g.releaseDate&&!/^\d{4}-\d{2}-\d{2}$/.test(g.releaseDate))||!plain(g.updatedAt,60)||!plain(g.version,50))return false;
    if(g.url&&!validExternalUrl(g.url))return false;
    if((g.status==="公開中"||g.status==="β版")&&(!validExternalUrl(g.url)||!g.releaseDate))return false;
    seen.add(g.id);
  }
  for(const posts of [d.diary,d.devlog]){
    if(posts.length>1000)return false;
    const ids=new Set();
    for(const p of posts){
      if(!p||!plain(p.id,100)||!p.id||ids.has(p.id)||!plain(p.title,160)||!p.title.trim()||!plain(p.body,30000)||!p.body.trim()||!plain(p.createdAt,60)||!Number.isFinite(Date.parse(p.createdAt))||!plain(p.updatedAt,60)||!Number.isFinite(Date.parse(p.updatedAt)))return false;
      ids.add(p.id);
    }
  }
  return true;
}
export async function saveData(env:Env,data:SiteData,revision:number){
  const serialized=JSON.stringify(data);
  if(new TextEncoder().encode(serialized).byteLength>1_000_000)return {status:400,error:"保存容量を超えています。"};
  const result=revision===0?await env.DB.prepare("INSERT OR IGNORE INTO content(key,data,revision) VALUES('site',?,1)").bind(serialized).run():await env.DB.prepare("UPDATE content SET data=?, revision=revision+1 WHERE key='site' AND revision=?").bind(serialized,revision).run();
  if(!result.meta.changes)return {status:409,error:"他の画面で更新されました。ページを再読み込みしてください。"};
  return {status:200,revision:revision+1};
}
