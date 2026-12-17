'use strict';
const byId=id=>document.getElementById(id);
const groups=['Мутанты','Группировки','Помощь','Помехи'];
const icons=['monsters','groups','help','trouble'];
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const rub=price=>price.toLocaleString('ru-RU')+' ₽';
const cards=byId('cards');
const indexKey='mooniverse:starred:v1';
let favorites=new Set(), group=-1, favoritesOnly=false, current=null, hideTimer, serial=0;
try {
  const saved=JSON.parse(localStorage.getItem(indexKey)||'[]');
  favorites=new Set(saved.filter(code=>ZL_CATALOG.some(e=>e.code===code)));
} catch {}
function linkFor(e){
  const u=new URL('https://donatex.gg/donate/mooniverse');
  u.searchParams.set('amount', e.price);
  u.searchParams.set('currency','RUB');
  u.hash='zl='+e.code;
  return u.href;
}
function toast(text){
  const out=byId('toast');
  clearTimeout(hideTimer);out.hidden=false;out.textContent=text;
  hideTimer=setTimeout(()=>out.hidden=true,3200);
}
function pick(item,manual=false){
  const text=String(item.price);
  current=item;
  const myId=++serial;
  function show(copied){
    if(myId!==serial)return;
    const value=rub(item.price);
    byId('last').textContent=item.name+' · '+value;
    byId('feedback').textContent=copied?'Сумма скопирована. Вставь её в поле «Сумма» в DonateX.':'Введи в DonateX ровно '+value+'. Сообщение можно оставить пустым.';
    byId('selection').hidden=false;
    if(manual||!copied)toast(copied?'Скопировано · '+value:'Скопируй вручную · '+value);
  }
  if(navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext)
    navigator.clipboard.writeText(text).then(()=>show(true),()=>show(false));
  else show(false);
}
function updateFavorites(){
  byId('favCount').textContent=favorites.size;
  byId('faves').setAttribute('aria-pressed',String(favoritesOnly));
}
function makeCard(e){
  const tile=document.createElement('article');
  tile.className='tile';
  const link=document.createElement('a');
  link.href=linkFor(e);link.target='_blank';link.rel='noopener noreferrer';
  link.className='jump';
  const label=e.name+' · ровно '+rub(e.price);
  link.setAttribute('aria-label',label+' · скопировать сумму и открыть DonateX в новой вкладке');
  link.title='Скопировать '+rub(e.price)+' и открыть DonateX';
  const special=e.art==='drop_weapon'||e.art==='wasd_mode';
  const n=special?(e.art==='drop_weapon'?11:15):e.tile;
  const paint=special?(e.art==='drop_weapon'?'items drop':'zone wasd'):e.art;
  link.innerHTML='<span class="art"><span class="paint '+paint+'"></span>'+
    (e.art==='wasd_mode'?'<span class="keys"><kbd>W</kbd><kbd>D</kbd><kbd>A</kbd><kbd>S</kbd></span>':'')+
    '<span class="groupTag g'+e.group+'">'+icon(icons[e.group])+groups[e.group]+'</span></span>'+
    '<span class="caption"><span class="title"></span></span>';
  link.querySelector('.paint').style.backgroundPosition=(n%4)*100/3+'% '+Math.floor(n/4)*100/3+'%';
  link.querySelector('.title').textContent=e.name;
  link.addEventListener('click',ev=>{if(!ev.defaultPrevented)pick(e)});
  const fav=document.createElement('button');
  fav.className='fav';fav.type='button';fav.innerHTML=icon('heart');
  function mark(){
    const active=favorites.has(e.code);
    fav.setAttribute('aria-pressed',String(active));fav.title=active?'Убрать из избранного':'В избранное';
    fav.setAttribute('aria-label',fav.title+' · '+e.name);
  }
  fav.onclick=()=>{
    if(favorites.has(e.code))favorites.delete(e.code);else favorites.add(e.code);
    try{localStorage.setItem(indexKey,JSON.stringify([...favorites]))}catch{}
    mark();updateFavorites();
    if(favoritesOnly)render();
  };
  mark();
  const meta=document.createElement('div');
  meta.className='meta';
  meta.innerHTML='<button type="button">'+icon('copy')+'<span>Скопировать</span></button><span class="cost">'+rub(e.price)+'</span>';
  const cp=meta.querySelector('button');
  cp.title='Скопировать точную сумму';
  cp.setAttribute('aria-label',cp.title+' · '+rub(e.price));
  cp.onclick=()=>pick(e,true);
  tile.append(link,fav,meta);
  return tile;
}
const filters=['Все',...groups].map((name,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.innerHTML=icon(i?icons[i-1]:'grid')+name+(i===0?'<span class="badge">'+ZL_CATALOG.length+'</span>':'');
  button.onclick=()=>{
    group=i-1;
    if(group===-1)favoritesOnly=false;
    render();
    const bar=byId('groupsBar');
    if(bar.scrollWidth>bar.clientWidth){
      const b=button.getBoundingClientRect(), box=bar.getBoundingClientRect();
      if(b.left<box.left)bar.scrollLeft+=b.left-box.left-8;
      else if(b.right>box.right-8)bar.scrollLeft+=b.right-box.right+14;
    }
  };
  byId('groupsBar').append(button);return button;
});
function norm(s){return s.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[\s₽]/g,'')}
const aliases={
  ct_spawn_chimeras:'химера химеру',
  ct_spawn_dogs:'собака собаки пёс слепой пёс',
  ct_spawn_cats:'кошка кошки кот',
  ct_spawn_stalkers:'одиночка',
  ct_spawn_ecolog:'ученый эколог',
  ct_spawn_militaries:'военный армия',
  ct_god_mode:'бессмертие',
  ct_survival_kit:'аптечки лечение'
};
function render(){
  const q=norm(byId('query').value);
  filters.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===group+1)));
  updateFavorites();
  let selected=ZL_CATALOG.filter(e=>(!favoritesOnly||favorites.has(e.code)) &&
    (group===-1||e.group===group)&&(!q||[e.name,String(e.price),aliases[e.code]||''].some(x=>norm(x).includes(q))));
  const mode=byId('sortBy').value;
  if(mode==='asc')selected.sort((a,b)=>a.price-b.price);
  if(mode==='desc')selected.sort((a,b)=>b.price-a.price);
  if(mode==='az')selected.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  cards.replaceChildren(...selected.map(makeCard));
  byId('results').textContent='Событий найдено — '+selected.length;
  byId('empty').hidden=selected.length!==0;
  if(!selected.length){
    const noFav=favoritesOnly&&!favorites.size;
    byId('empty').querySelector('h2').textContent=noFav?'В избранном пока пусто':'Ничего не найдено';
    byId('empty').querySelector('p').textContent=noFav?'Нажми сердечко на карточке, чтобы сохранить событие.':'Измени запрос или выбери другую категорию.';
  }
}
byId('profile').textContent='Набор цен «'+ZL_PROFILE+'» · '+ZL_CATALOG.length+' событий';
byId('query').oninput=render;byId('sortBy').onchange=render;
byId('faves').onclick=()=>{favoritesOnly=!favoritesOnly;group=-1;byId('query').value='';byId('groupsBar').scrollLeft=0;render()};
byId('reset').onclick=()=>{group=-1;favoritesOnly=false;byId('query').value='';byId('groupsBar').scrollLeft=0;render()};
byId('retry').onclick=()=>{if(current)pick(current,true)};
byId('clearLast').onclick=()=>{serial++;byId('selection').hidden=true};
byId('about').onclick=()=>byId('how').showModal();
byId('dismiss').onclick=event=>{event.preventDefault();byId('how').close()};
byId('how').onclick=e=>{
  if(e.target!==byId('how'))return;
  const r=e.target.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();
};
const first=ZL_CATALOG.find(x=>ZL_CATALOG.some(y=>y.price===x.price+1));
const next=first && ZL_CATALOG.find(x=>x.price===first.price+1);
byId('example').textContent=next?'Например, '+rub(first.price)+' — '+first.name.toLowerCase('ru')+', а '+rub(next.price)+' — '+next.name.toLowerCase('ru')+'.':'';
render();
