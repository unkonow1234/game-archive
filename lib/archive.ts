export const statuses = ["公開中","β版","開発中","公開停止"] as const;
export const devices = ["PC専用","スマートフォン専用","PC・スマートフォン"] as const;
export type Game = { id:string; title:string; url:string; thumbnail:string; description:string; genre:string; status:typeof statuses[number]; releaseDate:string; updatedAt:string; version:string; device:typeof devices[number] };
export type Post = {id:string; title:string; body:string; createdAt:string; updatedAt:string};
export type SiteData = {games:Game[]; diary:Post[]; devlog:Post[]; settings:{name:string; subtitle:string; about:string}};
export type Stats = {day:string; kind:string; game_id:string; total:number}[];
export const defaults:SiteData = {
  settings:{name:"GAME ARCHIVE",subtitle:"自作ゲームと、日々の記録。",about:"自作のブラウザゲームや開発記録をまとめる個人サイトです。"},
  games:[
    {id:"project-r",title:"Project R",url:"",thumbnail:"/covers/project-r.jpg",description:"近未来を舞台とした、対戦型3D FPS。",genre:"FPS",status:"開発中",releaseDate:"",updatedAt:"",version:"",device:"PC専用"},
    {id:"nagimachi",title:"凪町荘",url:"",thumbnail:"/covers/nagimachi.jpg",description:"館を探索し、謎を解きながら脱出を目指すホラーゲーム。",genre:"探索・ホラー",status:"開発中",releaseDate:"",updatedAt:"",version:"",device:"PC専用"},
    {id:"typing",title:"English Typing Quiz",url:"",thumbnail:"/covers/typing.jpg",description:"英単語の意味を考えながらキーボードで答えるタイピングクイズ。",genre:"学習・タイピング",status:"開発中",releaseDate:"",updatedAt:"",version:"",device:"PC専用"}
  ], diary:[], devlog:[]
};
export const isLaunchable = (g:Game) => (g.status==="公開中" || g.status==="β版") && validExternalUrl(g.url);
export function validExternalUrl(value:string) {
  try {const u = new URL(value);return ["https:","http:"].includes(u.protocol) && !u.username && !u.password;} catch{return false;}
}
export function validImage(value:string) {
  if(!value) return true;
  if (/^\/(?:covers|images)\/[a-zA-Z0-9][a-zA-Z0-9_./-]*\.(?:png|jpe?g|webp|gif|avif)$/i.test(value) && !value.includes("..") && !value.includes("//")) return true;
  try { const u = new URL(value); return u.protocol==="https:" && !u.username && !u.password; } catch { return false; }
}
export const sortGames = (games:Game[]) => [...games].sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate));
export const sortPosts = (posts:Post[]) => [...posts].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
export const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export function displayDate(d:string){return d?d.slice(0,10).replaceAll("-","."):"未設定";}
export function postDate(d:string){if(!d)return "";return new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(d));}
