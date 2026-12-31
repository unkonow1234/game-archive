"use client";
import {useState,useEffect} from "react";
import {Gamepad2,Monitor,Smartphone,Play,CalendarDays,BookOpen,Code2,LockKeyhole,Menu,X,ChevronRight,Image as ImageIcon} from "lucide-react";
import {type SiteData,type Game,type Post,sortGames,sortPosts,displayDate,postDate,isLaunchable,validExternalUrl,validImage} from "../lib/archive";

const nav=[["home","ホーム"],["games","ゲーム"],["diary","日記"],["devlog","開発記録"],["about","サイトについて"]];

export function MarkdownBody({body}:{body:string}){
  function inline(line:string){return line.split(/(!?\[[^\]]*\]\([^\s)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part,i)=>{
    const match=part.match(/^(!?)\[([^\]]*)\]\(([^)]+)\)$/);
    if(match){const [,image,label,url]=match;if(image&&validImage(url))return <img className="post-image" src={url} alt={label} key={i} loading="lazy"/>;if(!image&&validExternalUrl(url))return <a key={i} href={url} target="_blank" rel="noopener noreferrer">{label}</a>;}
    if(part.startsWith("**")&&part.endsWith("**")&&part.length>4)return <strong key={i}>{part.slice(2,-2)}</strong>;
    if(part.startsWith("*")&&part.endsWith("*")&&part.length>2)return <em key={i}>{part.slice(1,-1)}</em>;
    return part;
  });}
  return <div className="post-body">{body.split("\n").map((line,i)=>line.startsWith("## ")?<h3 key={i}>{inline(line.slice(3))}</h3>:line.startsWith("# ")?<h2 key={i}>{inline(line.slice(2))}</h2>:<p key={i}>{line?inline(line):<br/>}</p>)}</div>
}
export function Status({status}:{status:Game["status"]}){return <span className={"status "+({"公開中":"live","β版":"beta","開発中":"dev","公開停止":"stopped"}[status])}><i/>{status}</span>}
function Cover({game}:{game:Game}){
  const [failed,setFailed]=useState(false);
  return <div className={"game-cover cover-"+game.id}>
    {game.thumbnail&&!failed?<img src={game.thumbnail} alt={game.title+"のサムネイル"} onError={()=>setFailed(true)} loading="lazy"/>:<div className="cover-fallback"><Gamepad2 size={40}/><span>{game.title}</span></div>}
    {game.thumbnail.startsWith("/covers/")&&<span className="cover-label">コンセプト画像</span>}
  </div>;
}
function GameRow({game,mobile}:{game:Game;mobile:boolean}){
  const compatible=mobile?game.device!=="PC専用":game.device!=="スマートフォン専用";
  const enabled=isLaunchable(game)&&compatible;
  const reason=!compatible?"このデバイスには非対応":game.status==="公開停止"?"公開停止中":game.status==="開発中"?"開発中":"URL未登録";
  return <article className="game-row">
    <Cover game={game}/>
    <div className="game-description">
      <div className="game-meta"><Status status={game.status}/>{game.genre&&<span className="genre">{game.genre}</span>}</div>
      <h2>{game.title}</h2><p>{game.description||"紹介文はまだありません。"}</p>
      <div className="game-details"><span>{game.device==="スマートフォン専用"?<Smartphone size={15}/>:<Monitor size={15}/>} {game.device}</span>{game.releaseDate&&<span><CalendarDays size={14}/> {displayDate(game.releaseDate)}</span>}{game.version&&<span>v{game.version}</span>}</div>
    </div>
    <div className="game-actions">{enabled?<a className="btn primary" href={game.url} target="_blank" rel="noopener noreferrer" onClick={()=>fetch("/api/events",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"launch",gameId:game.id}),keepalive:true}).catch(()=>{})}><Play size={16} fill="currentColor"/> プレイする</a>:<button className="btn unavailable" disabled><LockKeyhole size={15}/>{reason}</button>}{enabled&&<small>別タブで開きます</small>}</div>
  </article>;
}
function PostList({posts,type,compact,onOpen}:{posts:Post[];type:string;compact?:boolean;onOpen:(id:string)=>void}){
  if(!posts.length)return <div className="empty-post"><BookOpen size={24}/><div><strong>まだ{type}はありません</strong><p>投稿があると、ここに掲載されます。</p></div></div>;
  return <div className="post-list">{sortPosts(posts).slice(0,compact?3:undefined).map(p=><button className="post-row" key={p.id} onClick={()=>onOpen(p.id)}><time>{postDate(p.createdAt)}</time><strong>{p.title}</strong><ChevronRight size={18}/></button>)}</div>;
}
export default function PublicArchive({data}:{data:SiteData}){
  const [view,setView]=useState("home"),[mobile,setMobile]=useState(false),[menu,setMenu]=useState(false),[selected,setSelected]=useState("");
  useEffect(()=>{
    function route(){const [tab,id]=window.location.hash.slice(1).split("/");setView(nav.some(n=>n[0]===tab)?tab:"home");setSelected(id||"");setMenu(false);window.scrollTo({top:0,behavior:"instant"});}
    route();window.addEventListener("hashchange",route);
    const mq=window.matchMedia("(max-width: 767px) and (pointer: coarse)");const check=()=>setMobile(mq.matches||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1));check();mq.addEventListener("change",check);
    fetch("/api/events",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"view"}),keepalive:true}).catch(()=>{});
    return()=>{window.removeEventListener("hashchange",route);mq.removeEventListener("change",check);};
  },[]);
  const games=sortGames(data.games);
  const postType=view==="devlog"?"開発記録":"日記";const posts=view==="devlog"?data.devlog:data.diary;
  const post=posts.find(p=>p.id===selected);
  const openPost=(section:string,id:string)=>{window.location.hash=section+"/"+id;};
  return <div className="public-site">
    <header className="site-header"><div className="header-inner"><a className="brand" href="#home"><span className="brand-icon"><Gamepad2 size={24} strokeWidth={2.3}/></span><span>{data.settings.name}</span></a><button className="mobile-menu" onClick={()=>setMenu(!menu)} aria-label="メニュー">{menu?<X/>:<Menu/>}</button><nav className={menu?"public-nav open":"public-nav"}>{nav.map(([key,label])=><a key={key} className={view===key?"active":""} href={"#"+key}>{label}</a>)}</nav></div></header>
    <main className="site-main">
      {(view==="home"||view==="games")&&<>
      <section className="page-intro"><div><div className="eyebrow">MY GAME COLLECTION</div><h1>自作ゲーム<span className="blue">.</span></h1><p>{data.settings.subtitle}</p></div><div className="collection-count"><Gamepad2 size={22}/><strong>{games.length}</strong><span>作品</span></div></section>
      <section className="games-section" aria-label="ゲーム一覧"><div className="section-bar"><h2>ゲーム一覧</h2><span>公開日が新しい順</span></div>{games.length?<div className="game-list">{games.map(game=><GameRow key={game.id} game={game} mobile={mobile}/>)}</div>:<div className="empty-post"><Gamepad2/><p>ゲームはまだ登録されていません。</p></div>}</section>
      {view==="home"&&<section className="latest"><div className="section-bar"><h2><BookOpen size={22}/> 最新の日記</h2><a href="#diary">日記一覧 <ChevronRight size={16}/></a></div><PostList posts={data.diary} type="日記" compact onOpen={id=>openPost("diary",id)}/></section>}
      </>}
      {(view==="diary"||view==="devlog")&&<><section className="page-intro small-intro"><div><div className="eyebrow">{view==="devlog"?"DEVELOPMENT LOG":"DIARY"}</div><h1>{postType}<span className="blue">.</span></h1></div></section>{post?<article className="article"><a href={"#"+view} className="back-link">{postType}一覧に戻る</a><time>{postDate(post.createdAt)}</time><h2>{post.title}</h2><MarkdownBody body={post.body}/></article>:<PostList posts={posts} type={postType} onOpen={id=>openPost(view,id)}/>}</>}
      {view==="about"&&<><section className="page-intro small-intro"><div><div className="eyebrow">ABOUT</div><h1>サイトについて<span className="blue">.</span></h1></div></section><article className="about-content"><Gamepad2 size={38} className="blue"/><h2>{data.settings.name}</h2><MarkdownBody body={data.settings.about}/></article></>}
    </main>
    <footer className="site-footer"><div><span>© {new Date().getFullYear()} {data.settings.name}</span><a href="/admin"><LockKeyhole size={14}/> 管理者ログイン</a></div></footer>
  </div>
}
