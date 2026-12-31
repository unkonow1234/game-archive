import {auth,configured,isAdmin,type Env} from "./auth";
import {readData,readStats,publicData,validateData,saveData} from "./data";
import {today,isLaunchable} from "../lib/archive";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
function sameOrigin(req:Request){return req.headers.get("Origin")===new URL(req.url).origin;}
async function input(req:Request,max:number){
  if(!req.headers.get("content-type")?.includes("application/json"))throw Error("invalid content type");
  const declared=Number(req.headers.get("content-length")||"0");
  if(declared>max)throw Error("too large");
  // Bound actual request size, including requests without Content-Length.
  const reader=req.body?.getReader();
  if(!reader)throw Error("empty");
  const chunks:Uint8Array[]=[];
  let total=0;
  while(true){const {value,done}=await reader.read();if(done)break;if(value){total+=value.byteLength;if(total>max){await reader.cancel();throw Error("too large");}chunks.push(value);}}
  const all=new Uint8Array(total);let i=0;for(const c of chunks){all.set(c,i);i+=c.byteLength;}
  return JSON.parse(new TextDecoder().decode(all));
}
export default {async fetch(req:Request,env:Env):Promise<Response>{
  const url=new URL(req.url),path=url.pathname;
  try {
    if(path.startsWith("/auth/"))return await auth(req,env);
    if(path==="/api/content"){
      if(req.method==="GET"){
        const admin=url.searchParams.get("admin")==="1";
        if(admin&&!(await isAdmin(req,env)))return json({error:"管理者権限が必要です。",configured:configured(env)},401);
        const result=await readData(env);
        return json(admin?{...result,stats:await readStats(env)}:{...result,data:publicData(result.data)});
      }
      if(req.method==="PUT"){
        if(!sameOrigin(req)||!(await isAdmin(req,env)))return json({error:"管理者権限が必要です。"},403);
        const {data,revision}=await input(req,1_200_000);
        if(!validateData(data)||!Number.isInteger(revision)||revision<0)return json({error:"入力内容を確認してください。公開するゲームにはURLと公開日が必要です。"},400);
        const result=await saveData(env,data,revision);
        return json(result.status===200?{revision:result.revision}:{error:result.error},result.status);
      }
      return json({error:"Method not allowed"},405);
    }
    if(path==="/api/events"){
      if(req.method!=="POST"||!sameOrigin(req))return json({error:"Forbidden"},403);
      const {kind,gameId}=await input(req,1024);
      if(kind!=="view"&&kind!=="launch")return json({error:"Invalid event"},400);
      let id="";
      if(kind==="launch"){
        if(typeof gameId!=="string")return json({error:"Invalid game"},400);
        const {data}=await readData(env);
        if(!data.games.some(g=>g.id===gameId&&isLaunchable(g)))return json({error:"Game not available"},400);
        id=gameId;
      }
      await env.DB.prepare("INSERT INTO analytics(day,kind,game_id,total) VALUES(?,?,?,1) ON CONFLICT(day,kind,game_id) DO UPDATE SET total=total+1").bind(today(),kind,id).run();
      return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
    }
    if(path.startsWith("/api/"))return json({error:"Not found"},404);
    return env.ASSETS.fetch(req);
  }catch(e){
    console.error("Archive request failed",path,e instanceof Error?e.name:"unknown");
    return json({error:"処理に失敗しました。データベース設定または入力内容を確認してください。"},500);
  }
}};
