async function hmac(keyBytes,message){
  const key=await crypto.subtle.importKey("raw",keyBytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(message)));
}
function hexBytes(s){const a=new Uint8Array(s.length/2);for(let i=0;i<a.length;i++)a[i]=parseInt(s.slice(i*2,i*2+2),16);return a}
async function verifyTelegram(initData,botToken){
  if(!initData)throw new Error("Откройте приложение через Telegram");
  const p=new URLSearchParams(initData),hash=p.get("hash"),date=Number(p.get("auth_date"));
  if(!hash||!date)throw new Error("Некорректные данные Telegram");
  if(Math.abs(Date.now()/1000-date)>86400)throw new Error("Сессия устарела");
  p.delete("hash");
  const check=[...p.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(x=>x[0]+"="+x[1]).join("\n");
  const secret=await hmac(new TextEncoder().encode("WebAppData"),botToken);
  const calc=await hmac(secret,check),given=hexBytes(hash);if(calc.length!==given.length)throw new Error("Неверная подпись");
  let diff=0;for(let i=0;i<calc.length;i++)diff|=calc[i]^given[i];if(diff)throw new Error("Неверная подпись");
  const user=JSON.parse(p.get("user")||"{}");if(!user.id)throw new Error("Пользователь не найден");return user;
}
function json(d,s=200){return new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
async function sb(env,path,opts){
  const r=await fetch(env.SUPABASE_URL.replace(/\/$/,"")+"/rest/v1/"+path,Object.assign({},opts,{headers:Object.assign({"apikey":env.SUPABASE_SERVICE_ROLE_KEY,"Authorization":"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"Content-Type":"application/json"},opts&&opts.headers||{})}));
  const t=await r.text();let d;try{d=JSON.parse(t)}catch{d=t}if(!r.ok)throw new Error(typeof d==="string"?d:(d.message||d.hint||"Supabase error"));return d;
}
function allowed(env,id){return (env.ALLOWED_USER_IDS||"").split(",").map(x=>x.trim()).includes(String(id))}
async function auth(req,env){const u=await verifyTelegram(req.headers.get("X-Telegram-Init-Data")||"",env.BOT_TOKEN);if(!allowed(env,u.id))throw new Error("У вас нет доступа к приложению");return u}
async function bootstrap(user,env){
  await sb(env,"users",{method:"POST",headers:{"Prefer":"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({id:user.id,username:user.username||null,first_name:user.first_name||null})});
  const categories=await sb(env,"categories?select=*&order=name.asc");
  const brands=await sb(env,"brands?select=*&order=name.asc");
  const drinks=await sb(env,"drinks?select=*&order=created_at.desc");
  const ratings=await sb(env,"ratings?select=*");
  const users=await sb(env,"users?select=id,username,first_name");
  const um=new Map(users.map(x=>[String(x.id),x])),cm=new Map(categories.map(x=>[x.id,x])),bm=new Map(brands.map(x=>[x.id,x]));
  return {user,categories,brands,drinks:drinks.map(d=>Object.assign({},d,{category_name:cm.get(d.category_id)?.name||null,brand_name:bm.get(d.brand_id)?.name||null,ratings:ratings.filter(r=>r.drink_id===d.id).map(r=>Object.assign({},r,{username:um.get(String(r.user_id))?.username||null,first_name:um.get(String(r.user_id))?.first_name||null}))}))};
}
async function handle(req,env){
  const user=await auth(req,env),b=await req.json();
  if(b.action==="bootstrap")return json(await bootstrap(user,env));
  if(b.action==="create_brand"){const name=String(b.name||"").trim();if(!name)throw new Error("Введите название бренда");return json((await sb(env,"brands",{method:"POST",headers:{"Prefer":"return=representation"},body:JSON.stringify({name,category_id:b.category_id||null})}))[0])}
  if(b.action==="update_brand"){const name=String(b.name||"").trim();if(!name)throw new Error("Введите название бренда");return json((await sb(env,"brands?id=eq."+Number(b.id),{method:"PATCH",headers:{"Prefer":"return=representation"},body:JSON.stringify({name,category_id:b.category_id||null})}))[0])}
  if(b.action==="delete_brand")return json(await sb(env,"brands?id=eq."+Number(b.id),{method:"DELETE"}));
  if(b.action==="create_category"){const name=String(b.name||"").trim();if(!name)throw new Error("Введите название");return json((await sb(env,"categories",{method:"POST",headers:{"Prefer":"return=representation"},body:JSON.stringify({name})}))[0])}
  if(b.action==="update_category"){const name=String(b.name||"").trim();if(!name)throw new Error("Введите название");return json((await sb(env,"categories?id=eq."+Number(b.id),{method:"PATCH",headers:{"Prefer":"return=representation"},body:JSON.stringify({name})}))[0])}
  if(b.action==="delete_category")return json(await sb(env,"categories?id=eq."+Number(b.id),{method:"DELETE"}));
  if(b.action==="create_drink"){const name=String(b.name||"").trim();if(!name)throw new Error("Введите название");return json((await sb(env,"drinks",{method:"POST",headers:{"Prefer":"return=representation"},body:JSON.stringify({name:name,description:b.description||null,image_url:b.image_url||null,category_id:b.category_id||null,brand_id:b.brand_id||null,created_by:user.id})}))[0])}
  if(b.action==="update_drink"){const old=(await sb(env,"drinks?id=eq."+Number(b.id)+"&select=created_by"))[0];if(!old||Number(old.created_by)!==Number(user.id))throw new Error("Изменять можно только свои напитки");return json((await sb(env,"drinks?id=eq."+Number(b.id),{method:"PATCH",headers:{"Prefer":"return=representation"},body:JSON.stringify({name:String(b.name||"").trim(),description:b.description||null,image_url:b.image_url||null,category_id:b.category_id||null,brand_id:b.brand_id||null})}))[0])}
  if(b.action==="delete_drink"){const old=(await sb(env,"drinks?id=eq."+Number(b.id)+"&select=created_by"))[0];if(!old||Number(old.created_by)!==Number(user.id))throw new Error("Удалять можно только свои напитки");return json(await sb(env,"drinks?id=eq."+Number(b.id),{method:"DELETE"}))}
  if(b.action==="rate"){const rating=Number(b.rating);if(!Number.isInteger(rating)||rating<1||rating>10)throw new Error("Оценка должна быть от 1 до 10");return json((await sb(env,"ratings",{method:"POST",headers:{"Prefer":"resolution=merge-duplicates,return=representation"},body:JSON.stringify({drink_id:Number(b.drink_id),user_id:user.id,rating:rating})}))[0])}
  throw new Error("Неизвестное действие");
}
async function upload(req,env){
  await auth(req,env);const f=await req.formData(),file=f.get("file");if(!file||!file.arrayBuffer)throw new Error("Файл не найден");if(file.size>8*1024*1024)throw new Error("Фото больше 8 MB");if(!(file.type||"").startsWith("image/"))throw new Error("Только изображения");
  const ext=(file.type.split("/")[1]||"jpg").replace(/[^a-z0-9]/gi,""),path=Date.now()+"."+ext;
  const r=await fetch(env.SUPABASE_URL.replace(/\/$/,"")+"/storage/v1/object/"+env.SUPABASE_BUCKET+"/"+path,{method:"POST",headers:{"Authorization":"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"apikey":env.SUPABASE_SERVICE_ROLE_KEY,"Content-Type":file.type,"x-upsert":"true"},body:await file.arrayBuffer()});
  if(!r.ok)throw new Error(await r.text());
  return json({url:env.SUPABASE_URL.replace(/\/$/,"")+"/storage/v1/object/public/"+env.SUPABASE_BUCKET+"/"+path});
}
export async function onRequestPost({request,env}){try{const u=new URL(request.url);if(u.pathname==="/api/upload")return await upload(request,env);return await handle(request,env)}catch(e){return json({error:e.message||"Ошибка"},400)}}
