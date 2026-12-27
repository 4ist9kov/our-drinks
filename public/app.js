const tg=window.Telegram&&window.Telegram.WebApp;
if(tg){tg.ready();tg.expand();}
const state={drinks:[],categories:[],selectedCategory:null,search:"",currentUser:null,rating:0};
const $=s=>document.querySelector(s);
const esc=v=>String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initData=()=>tg?tg.initData:"";

async function api(action,extra={}){
  const r=await fetch("/api",{method:"POST",headers:{"Content-Type":"application/json","X-Telegram-Init-Data":initData()},body:JSON.stringify(Object.assign({action:action},extra))});
  const d=await r.json().catch(()=>({error:"Ошибка сервера"}));
  if(!r.ok)throw new Error(d.error||"Ошибка");
  return d;
}
function toast(m){const e=$("#toast");e.textContent=m;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2200)}
function avg(d){if(!d.ratings||!d.ratings.length)return null;return d.ratings.reduce((a,r)=>a+r.rating,0)/d.ratings.length}

function renderCategories(){
  const e=$("#categoryChips");
  e.innerHTML='<button class="chip '+(state.selectedCategory===null?"active":"")+'" data-cat="">Все</button>'+
    state.categories.map(c=>'<button class="chip '+(state.selectedCategory===c.id?"active":"")+'" data-cat="'+c.id+'">'+esc(c.name)+'</button>').join("");
  e.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{state.selectedCategory=b.dataset.cat?Number(b.dataset.cat):null;renderAll()});
}
function filtered(){const q=state.search.trim().toLowerCase();return state.drinks.filter(d=>(state.selectedCategory===null||d.category_id===state.selectedCategory)&&(!q||d.name.toLowerCase().includes(q)||(d.description||"").toLowerCase().includes(q)))}
function renderDrinks(){
  const list=filtered(),g=$("#drinkGrid");$("#emptyState").classList.toggle("hidden",list.length!==0);
  g.innerHTML=list.map(d=>{const a=avg(d);const img=d.image_url?'<img class="drink-photo" src="'+esc(d.image_url)+'" alt="">':'<div class="drink-photo placeholder">🥤</div>';
    return '<article class="drink-card" data-id="'+d.id+'">'+img+'<div class="drink-info"><div class="drink-name">'+esc(d.name)+'</div><div class="drink-meta"><span>'+esc(d.category_name||"Без категории")+'</span><span class="rating">'+(a===null?"—":"⭐ "+a.toFixed(1))+'</span></div></div></article>'}).join("");
  g.querySelectorAll(".drink-card").forEach(c=>c.onclick=()=>openDrink(Number(c.dataset.id)));
}
function renderAll(){renderCategories();renderDrinks()}
function openSheet(html){$("#sheetContent").innerHTML=html;$("#sheetBackdrop").classList.remove("hidden");requestAnimationFrame(()=>$("#sheet").classList.add("open"))}
function closeSheet(){$("#sheet").classList.remove("open");setTimeout(()=>$("#sheetBackdrop").classList.add("hidden"),220)}
$("#sheetBackdrop").onclick=closeSheet;

function openDrink(id){
  const d=state.drinks.find(x=>x.id===id);if(!d)return;const a=avg(d);const mine=(d.ratings||[]).find(r=>r.user_id===state.currentUser.id)?.rating;
  openSheet((d.image_url?'<img class="sheet-img" src="'+esc(d.image_url)+'" alt="">':"")+
    '<h2>'+esc(d.name)+'</h2><div class="detail-desc">'+esc(d.description||"Описание не добавлено.")+'</div>'+
    '<div class="detail-row"><span>Категория</span><strong>'+esc(d.category_name||"Без категории")+'</strong></div>'+
    (d.ratings||[]).map(r=>'<div class="detail-row"><span>👤 '+esc(r.first_name||r.username||"Пользователь")+'</span><strong class="rating">⭐ '+r.rating+'/10</strong></div>').join("")+
    '<div class="detail-row"><span>Средняя оценка</span><strong class="rating">'+(a===null?"—":"⭐ "+a.toFixed(1)+"/10")+'</strong></div>'+
    '<button class="btn" id="rateBtn">'+(mine?"Изменить мою оценку ("+mine+"/10)":"Поставить мою оценку")+'</button>'+
    (state.currentUser.id===d.created_by?'<button class="btn secondary" id="editBtn">Редактировать</button><button class="btn danger" id="deleteBtn">Удалить напиток</button>':""));
  $("#rateBtn").onclick=()=>openRating(d.id,mine||0);
  $("#editBtn")?.addEventListener("click",()=>openDrinkForm(d));
  $("#deleteBtn")?.addEventListener("click",async()=>{if(!confirm("Удалить напиток?"))return;try{await api("delete_drink",{id:d.id});closeSheet();await load();toast("Напиток удалён")}catch(e){toast(e.message)}});
}
function openRating(id,current){
  state.rating=current;openSheet('<h2>Моя оценка</h2><p>От 1 до 10.</p><div class="stars">'+Array.from({length:10},(_,i)=>'<button class="star-btn '+(i<state.rating?"selected":"")+'" data-r="'+(i+1)+'">'+(i+1)+'</button>').join("")+'</div><button class="btn" id="saveRating">Сохранить</button>');
  $(".stars").querySelectorAll("button").forEach(b=>b.onclick=()=>{state.rating=Number(b.dataset.r);$(".stars").querySelectorAll("button").forEach(x=>x.classList.toggle("selected",Number(x.dataset.r)<=state.rating))});
  $("#saveRating").onclick=async()=>{try{await api("rate",{drink_id:id,rating:state.rating});closeSheet();await load();toast("Оценка сохранена")}catch(e){toast(e.message)}};
}
async function upload(file){
  const fd=new FormData();fd.append("file",file);
  const r=await fetch("/api/upload",{method:"POST",headers:{"X-Telegram-Init-Data":initData()},body:fd});const d=await r.json();if(!r.ok)throw new Error(d.error||"Ошибка фото");return d.url;
}
function openDrinkForm(existing){
  state.rating=existing&&existing.ratings?(existing.ratings.find(r=>r.user_id===state.currentUser.id)?.rating||0):0;
  openSheet('<h2>'+(existing?"Редактировать":"Добавить")+' напиток</h2><form class="form" id="drinkForm">'+
    '<label>Фотография<input id="photo" type="file" accept="image/*" '+(existing&&existing.image_url?"":"required")+'></label>'+
    '<label>Название<input id="name" required value="'+esc(existing?existing.name:"")+'"></label>'+
    '<label>Описание<textarea id="description">'+esc(existing?existing.description:"")+'</textarea></label>'+
    '<label>Категория<select id="category"><option value="">Без категории</option>'+state.categories.map(c=>'<option value="'+c.id+'" '+(existing&&existing.category_id===c.id?"selected":"")+'>'+esc(c.name)+'</option>').join("")+'</select></label>'+
    '<label>Моя оценка</label><div class="stars">'+Array.from({length:10},(_,i)=>'<button type="button" class="star-btn '+(i<state.rating?"selected":"")+'" data-r="'+(i+1)+'">'+(i+1)+'</button>').join("")+'</div>'+
    '<button class="btn" type="submit">'+(existing?"Сохранить":"Добавить")+'</button></form>');
  $("#drinkForm").querySelectorAll(".star-btn").forEach(b=>b.onclick=()=>{state.rating=Number(b.dataset.r);$("#drinkForm").querySelectorAll(".star-btn").forEach(x=>x.classList.toggle("selected",Number(x.dataset.r)<=state.rating))});
  $("#drinkForm").onsubmit=async e=>{e.preventDefault();try{let image_url=existing?existing.image_url:null;const f=$("#photo").files[0];if(f)image_url=await upload(f);const payload={id:existing&&existing.id,name:$("#name").value.trim(),description:$("#description").value.trim(),category_id:$("#category").value?Number($("#category").value):null,image_url:image_url};const d=await api(existing?"update_drink":"create_drink",payload);if(state.rating)await api("rate",{drink_id:d.id,rating:state.rating});closeSheet();await load();toast(existing?"Сохранено":"Напиток добавлен")}catch(err){toast(err.message)}}};
}
function openCategories(){
  openSheet('<h2>Категории</h2><div id="catList">'+state.categories.map(c=>'<div class="cat-row"><span>🏷️ '+esc(c.name)+'</span><div class="cat-actions"><button class="small-btn" data-edit="'+c.id+'">Изм.</button><button class="small-btn" data-del="'+c.id+'">Удал.</button></div></div>').join("")+'</div><button class="btn" id="addCat">＋ Добавить категорию</button>');
  $("#addCat").onclick=()=>categoryForm();
  $("#catList").querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>categoryForm(state.categories.find(c=>c.id===Number(b.dataset.edit))));
  $("#catList").querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(!confirm("Удалить категорию?"))return;try{await api("delete_category",{id:Number(b.dataset.del)});await load();openCategories();toast("Категория удалена")}catch(e){toast(e.message)}});
}
function categoryForm(existing){
  openSheet('<h2>'+(existing?"Изменить":"Новая")+' категория</h2><form class="form" id="catForm"><label>Название<input id="catName" required value="'+esc(existing?existing.name:"")+'"></label><button class="btn" type="submit">'+(existing?"Сохранить":"Создать")+'</button></form>');
  $("#catForm").onsubmit=async e=>{e.preventDefault();try{await api(existing?"update_category":"create_category",{id:existing&&existing.id,name:$("#catName").value.trim()});await load();openCategories();toast("Готово")}catch(err){toast(err.message)}};
}
document.querySelectorAll(".nav-btn").forEach(b=>b.onclick=()=>{document.querySelectorAll(".nav-btn").forEach(x=>x.classList.toggle("active",x===b));if(b.dataset.tab==="add")openDrinkForm();if(b.dataset.tab==="categories")openCategories();if(b.dataset.tab==="drinks")closeSheet()});
$("#searchInput").oninput=e=>{state.search=e.target.value;renderDrinks()};$("#refreshBtn").onclick=load;
async function load(){ $("#drinkGrid").innerHTML='<div class="loading">Загрузка...</div>';try{const d=await api("bootstrap");state.currentUser=d.user;state.categories=d.categories;state.drinks=d.drinks;renderAll()}catch(e){$("#drinkGrid").innerHTML='<div class="loading">Ошибка: '+esc(e.message)+'</div>'}}
load();
