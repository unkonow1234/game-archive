import {useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {Gamepad2,LockKeyhole,RefreshCw} from "lucide-react";
import PublicArchive from "../components/archive-public";
import Admin from "../components/archive-admin";
import {type SiteData,type Stats,defaults} from "../lib/archive";
import "./globals.css";

type ArchiveResponse={data:SiteData;revision:number;stats?:Stats};
type LoadState={kind:"loading"}|{kind:"ready";value:ArchiveResponse}|{kind:"login";configured:boolean}|{kind:"error";message:string};
const adminPage=window.location.pathname==="/admin"||window.location.pathname==="/admin/";
function LoginForm(){
  const [id,setId]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function login(e:React.FormEvent){
    e.preventDefault();if(busy)return;setBusy(true);setError("");
    try{
      const r=await fetch("/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({id,password})});
      const result=await r.json() as {ok?:boolean;error?:string};
      if(!r.ok||!result.ok)throw Error(result.error||"ログインに失敗しました。");
      setPassword("");window.location.replace("/admin");
    }catch(e:any){setError(e.message||"ログインに失敗しました。");setPassword("");}
    finally{setBusy(false);}
  }
  return <form className="login-form" onSubmit={login}>
    <label className="field"><span>ログインID</span><input autoComplete="username" value={id} onChange={e=>setId(e.target.value)} required maxLength={80}/></label>
    <label className="field"><span>パスワード</span><input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={256}/></label>
    {error&&<p role="alert" className="error">{error}</p>}
    <button type="submit" className="btn primary" disabled={busy}>{busy?"ログイン中…":"ログイン"}</button>
  </form>;
}
function App(){
  const [state,setState]=useState<LoadState>({kind:"loading"});
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(adminPage?"/api/content?admin=1":"/api/content",{cache:"no-store",credentials:"same-origin",signal:controller.signal})
      .then(async r=>{
        const data=await r.json() as any;
        if(adminPage&&r.status===401){setState({kind:"login",configured:!!data.configured});return;}
        if(!r.ok||!data.data||typeof data.revision!=="number") throw Error(data.error||"サイトの情報を読み込めませんでした。");
        setState({kind:"ready",value:data});
        document.title=data.data.settings.name+(adminPage?" | 管理画面":" | 自作ゲーム・日記");
      })
      .catch(e=>{if(e.name!=="AbortError")setState({kind:"error",message:e.message||"通信エラーが発生しました。"});});
    return()=>controller.abort();
  },[reload]);
  if(state.kind==="ready"){
    return adminPage?<Admin initial={state.value.data} revision={state.value.revision} stats={state.value.stats||[]} logout="/auth/logout"/>:<PublicArchive data={state.value.data}/>;
  }

  return <main className="login-page"><div className="login-panel"><a className="brand" href="/"><span className="brand-icon"><Gamepad2 size={24}/></span>{defaults.settings.name}</a>
    {state.kind==="loading"?<><h1>読み込み中</h1><p>サイトの情報を取得しています。</p></>:state.kind==="login"?<>
    <LockKeyhole className="login-icon" size={35}/><h1>管理者ログイン</h1>
    <p>{state.configured?"管理者用のログインIDとパスワードを入力してください。":"管理者認証が未設定です。Cloudflareの管理者設定を完了してください。"}</p>
    {state.configured&&<LoginForm/>}
    </>:<><h1>読み込みに失敗しました</h1><p>{state.message}</p><button className="btn primary" onClick={()=>{setState({kind:"loading"});setReload(n=>n+1)}}><RefreshCw size={16}/>再試行</button></>}
    <a className="muted" href="/">サイトに戻る</a>
  </div></main>;
}
createRoot(document.getElementById("root")!).render(<App/>);
