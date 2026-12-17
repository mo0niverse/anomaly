'use strict';
const byId=id=>document.getElementById(id);
const groups=['Мутанты','Группировки','Помощь','Помехи'];
const icons=['monsters','groups','help','trouble'];
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const rub=price=>price.toLocaleString('ru-RU')+' ₽';
const cards=byId('cards');
const indexKey='mooniverse:starred:v1';
const minimum=100;
const profiles=['CUSTOM','Низкий','Нормальный','Средний','Высокий','ZoneLink'];
const artwork=['mutants','zone','items','drop_weapon','wasd_mode'];
const validCode=code=>typeof code==='string' && /^[a-z0-9_]+$/.test(code);
const localCatalog=byId('localCatalog');
const sources=['./catalog.json','https://raw.githubusercontent.com/mo0niverse/anomaly/main/catalog.json'];
let events=[], revision=0, signature='', loading=false;
let favorites=new Set(), group=-1, favoritesOnly=false, current=null, hideTimer, serial=0;
try {
  const saved=JSON.parse(localStorage.getItem(indexKey)||'[]');
  if(Array.isArray(saved))favorites=new Set(saved.filter(validCode));
} catch {}

function validate(data){
  if(!data || data.version!==1 || !profiles.includes(data.profile) ||
     !Number.isSafeInteger(data.updated) || data.updated<=0 || !Array.isArray(data.events))return null;
  const codes=new Set(), exact=new Set(), commands=new Set(), checked=[];
  for(const entry of data.events){
    if(!entry || typeof entry!=='object')return null;
    const {code,name,price,group,art,tile,command}=entry;
    if(!validCode(code) || codes.has(code) || typeof name!=='string' || !name.trim() ||
       name.length>42 || /[\u0000-\u001f\u007f-\u009f]/.test(name) ||
       !Number.isFinite(price) || price<=0 || price>10000000 || Math.round(price*100)/100!==price ||
       !Number.isInteger(group) || group<0 || group>=groups.length ||
       !artwork.includes(art) || !Number.isInteger(tile) || tile<0 || tile>15 ||
       typeof command!=='string' || (command && !/^![а-яА-ЯёЁa-zA-Z0-9_-]{1,20}$/.test(command)))return null;
    const used=command?commands:exact;
    const key=command?command.toLowerCase():price;
    if(used.has(key))return null;
    used.add(key);
    codes.add(code);
    checked.push({code,name,price:command?Math.max(minimum,price):price,group,art,tile,command});
  }
  return {profile:data.profile,updated:data.updated,events:checked};
}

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
  hideTimer=setTimeout(()=>out.hidden=true,4800);
}
function amountHint(price){
  return price===minimum?'Оставь '+rub(minimum):'Замени '+rub(minimum)+' на '+rub(price);
}
function pick(item,manual=false){
  if(item.price<minimum || !events.includes(item))return;
  const text=item.command||String(item.price);
  current=item;
  const myId=++serial;
  function show(copied){
    if(myId!==serial)return;
    const value=rub(item.price);
    byId('last').textContent=item.name+' · '+(item.command?item.command+' · от ':'')+value;
    byId('feedback').textContent=item.command?
      (copied?'Команда скопирована. Вставь её':'Введи '+item.command)+' первым словом сообщения. Сумма от '+value+'.':
      (copied?'Цена скопирована. ':'Не удалось скопировать цену. ')+amountHint(item.price)+' в поле «Сумма» в DonateX.';
    byId('selection').hidden=false;
    if(manual||!copied)toast(item.command?
      (copied?'Скопировано · ':'Скопируй вручную · ')+item.command:
      (copied?'Цена скопирована. ':'Не удалось скопировать цену. ')+amountHint(item.price)+' в DonateX.');
  }
  try{
    if(navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext)
      navigator.clipboard.writeText(text).then(()=>show(true),()=>show(false));
    else show(false);
  }catch{show(false)}
}
const visibleFavorites=()=>events.filter(e=>favorites.has(e.code)).length;
function updateFavorites(){
  byId('favCount').textContent=visibleFavorites();
  byId('faves').setAttribute('aria-pressed',String(favoritesOnly));
}
function makeCard(e){
  const tile=document.createElement('article');
  const available=e.price>=minimum;
  const amount=(e.command?'от ':'')+rub(e.price);
  const copyTitle=e.command?'Скопировать команду':'Скопировать точную сумму';
  tile.className=available?'tile':'tile unavailable';
  if(amount.length>11)tile.classList.add('longPrice');
  const link=document.createElement(available?'a':'div');
  link.className='jump';
  if(available){
    link.href=linkFor(e);link.target='_blank';link.rel='noopener noreferrer';
    const label=e.name+' · '+(e.command?e.command+' · ':'ровно ')+amount;
    link.setAttribute('aria-label',label+' · '+copyTitle+' и открыть DonateX в новой вкладке'+(e.command?'':'. '+amountHint(e.price)+' в поле «Сумма».'));
    if(e.command)link.title='Скопировать '+e.command+' и открыть DonateX';
    link.addEventListener('click',ev=>{if(!ev.defaultPrevented)pick(e)});
  }else{
    link.title='Событие недоступно. Минимальный донат на канале — 100 ₽.';
  }
  const special=e.art==='drop_weapon'||e.art==='wasd_mode';
  const n=special?(e.art==='drop_weapon'?11:15):e.tile;
  const paint=special?(e.art==='drop_weapon'?'items drop':'zone wasd'):e.art;
  link.innerHTML='<span class="art"><span class="paint"></span>'+
    (e.art==='wasd_mode'?'<span class="keys"><kbd>W</kbd><kbd>D</kbd><kbd>A</kbd><kbd>S</kbd></span>':'')+
    '<span class="groupTag g'+e.group+'">'+icon(icons[e.group])+groups[e.group]+'</span></span>'+
    '<span class="caption"><span class="title"></span></span>';
  const image=link.querySelector('.paint');
  image.className='paint '+paint;
  image.style.backgroundPosition=(n%4)*100/3+'% '+Math.floor(n/4)*100/3+'%';
  link.querySelector('.title').textContent=e.name;
  if(available && !e.command){
    const hint=document.createElement('span');
    hint.className='priceHint';
    hint.setAttribute('aria-hidden','true');
    hint.textContent=amountHint(e.price);
    link.querySelector('.art').append(hint);
  }
  if(e.command){
    const instruction=document.createElement('span');
    instruction.className='command';
    instruction.textContent=e.command;
    link.querySelector('.caption').append(instruction);
  }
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
  if(available){
    const cp=document.createElement('button');
    cp.type='button';
    cp.innerHTML=icon('copy')+'<span>'+(e.command?'Команда':'Скопировать')+'</span>';
    cp.title=copyTitle;
    cp.setAttribute('aria-label',copyTitle+' · '+(e.command||amount));
    cp.onclick=()=>pick(e,true);
    meta.append(cp);
  }else{
    const note=document.createElement('span');
    note.className='minimum';
    note.textContent='Мин. 100 ₽';
    meta.append(note);
  }
  const cost=document.createElement('span');
  cost.className='cost';cost.textContent=amount;
  meta.append(cost);
  tile.append(link,fav,meta);
  return tile;
}
const filters=['Все',...groups].map((name,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.innerHTML=icon(i?icons[i-1]:'grid')+name+(i===0?'<span class="badge">…</span>':'');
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
function norm(s){return s.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[\s₽]/g,'').replace(/,/g,'.')}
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
  const selected=events.filter(e=>(!favoritesOnly||favorites.has(e.code)) &&
    (group===-1||e.group===group)&&(!q||[e.name,e.command,String(e.price),Object.hasOwn(aliases,e.code)?aliases[e.code]:''].some(x=>norm(x).includes(q))));
  const mode=byId('sortBy').value;
  if(mode==='asc')selected.sort((a,b)=>a.price-b.price);
  if(mode==='desc')selected.sort((a,b)=>b.price-a.price);
  if(mode==='az')selected.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  cards.replaceChildren(...selected.map(makeCard));
  byId('results').textContent='Событий найдено — '+selected.length;
  byId('empty').hidden=!revision || selected.length!==0;
  if(!selected.length){
    const noFav=favoritesOnly&&!visibleFavorites();
    byId('reset').hidden=!events.length;
    byId('empty').querySelector('h2').textContent=!events.length?'События временно выключены':noFav?'В избранном пока пусто':'Ничего не найдено';
    byId('empty').querySelector('p').textContent=!events.length?
      (localCatalog?'В этой копии нет активных событий.':'Когда стример включит события, они появятся здесь автоматически.'):
      noFav?'Нажми сердечко на карточке, чтобы сохранить событие.':'Измени запрос или выбери другую категорию.';
  }
}

function help(){
  const exact=events.filter(e=>!e.command && e.price>=minimum);
  const cmd=events.find(e=>e.command);
  const mixed=cmd && exact.length;
  const available=Boolean(cmd || exact.length);
  byId('lead').textContent=!available?'Сейчас нет доступных событий.':
    mixed?'Нажми на карточку, чтобы открыть DonateX. Скопируется точная сумма или команда для сообщения.':
    cmd?'Нажми на карточку, чтобы скопировать команду и открыть DonateX. Вставь команду в начало сообщения.':
    'Нажми на карточку, чтобы скопировать цену и открыть DonateX.';
  byId('amountTip').hidden=!exact.some(e=>e.price!==minimum);
  byId('steps').hidden=!available;
  byId('exactStep').hidden=!exact.length;
  byId('commandStep').hidden=!cmd;
  byId('explain').textContent=!available?
    (events.length?'Минимальная сумма на странице mooniverse — 100 ₽. Все события дешевле этой суммы.':'Сейчас все события выключены.'):
    mixed?'Для события с точной ценой оставь сообщение пустым или начни его с обычного текста. Для события с командой начни сообщение с указанной команды.':
    cmd?'Без команды донат просто поддержит стримера.':
    'Даже разница в 1 ₽ может запустить другое событие. Если такой цены в списке нет, донат просто поддержит стримера.';
  const pair=exact.find(x=>exact.some(y=>y.price===x.price+1));
  const second=pair && exact.find(x=>x.price===pair.price+1);
  const example=byId('example');
  example.textContent=cmd?'Например, для «'+cmd.name+'» отправь от '+rub(cmd.price)+' и напиши '+cmd.command+' в начале сообщения.':
    second?'Например, '+rub(pair.price)+' — «'+pair.name+'», а '+rub(second.price)+' — «'+second.name+'».':'';
  example.hidden=!example.textContent;
  byId('query').placeholder=cmd?'Найти событие':'Событие или цена';
  byId('query').setAttribute('aria-label',cmd?'Поиск по названию, команде или цене':'Поиск по названию или цене');
}

function clearSelection(){
  serial++;
  current=null;
  clearTimeout(hideTimer);
  byId('toast').hidden=true;
  byId('selection').hidden=true;
  byId('feedback').textContent='';
  byId('last').textContent='';
}

function accept(data){
  if(data.updated<=revision)return;
  const next=JSON.stringify([data.profile,data.events]);
  revision=data.updated;
  if(next===signature)return;
  signature=next;
  events=data.events;
  clearSelection();
  filters[0].querySelector('.badge').textContent=events.length;
  byId('profile').textContent='Набор цен «'+data.profile+'» · Событий — '+events.length;
  help();
  render();
}

function notice(text,retry=false){
  byId('sync').hidden=!text;
  byId('syncText').textContent=text;
  byId('refresh').hidden=!retry;
}

async function request(url){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),7000);
  try{
    const response=await fetch(url+'?v='+Date.now(),{
      cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal
    });
    if(!response.ok)return null;
    return validate(await response.json());
  }catch{return null}
  finally{clearTimeout(timer)}
}

async function refresh(){
  if(loading || localCatalog || document.hidden)return;
  loading=true;
  byId('refresh').disabled=true;
  try{
    const copies=await Promise.all(sources.map(request));
    const latest=copies.filter(Boolean).sort((a,b)=>b.updated-a.updated)[0];
    if(latest && latest.updated>=revision){
      accept(latest);
      if(!byId('sync').hidden)notice('');
    }else{
      notice(revision?'Не удалось обновить цены. Перед донатом дождись обновления.':
        'Не удалось загрузить события. Проверим ещё раз через 30 секунд.',true);
    }
  }finally{
    loading=false;
    byId('refresh').disabled=false;
  }
}

byId('query').oninput=render;byId('sortBy').onchange=render;
byId('faves').onclick=()=>{favoritesOnly=!favoritesOnly;group=-1;byId('query').value='';byId('groupsBar').scrollLeft=0;render()};
byId('reset').onclick=()=>{group=-1;favoritesOnly=false;byId('query').value='';byId('groupsBar').scrollLeft=0;render()};
byId('retry').onclick=()=>{if(current)pick(current,true)};
byId('clearLast').onclick=clearSelection;
byId('about').onclick=()=>byId('how').showModal();
byId('dismiss').onclick=event=>{event.preventDefault();byId('how').close()};
byId('how').onclick=e=>{
  if(e.target!==byId('how'))return;
  const r=e.target.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();
};
render();
if(localCatalog){
  let data;
  try{data=validate(JSON.parse(localCatalog.textContent))}catch{}
  if(data){accept(data);notice('')}
  else notice('В этой копии повреждён список событий. Открой свежую версию страницы.');
}else{
  byId('refresh').onclick=refresh;
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh()});
  setInterval(refresh,30000);
  refresh();
}
