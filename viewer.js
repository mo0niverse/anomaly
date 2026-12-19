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
// The same compact order is checked by ZoneLink against its active local rules.
// The checksum catches copy errors and stale prices. It never authorizes payment.
const cartLimit=12;
function cartHash(text){
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return (h>>>0).toString(16).toUpperCase().padStart(8,'0');
}
const itemId=e=>cartHash(e.code).slice(-4);
const cents=e=>Math.round(e.price*100);
const fingerprint=e=>[e.code,e.name,cents(e),e.command].join('|');
function orderFor(lines){
  let body='',stamp='',count=0,total=0;
  for(const {item,qty} of lines){
    body+=qty.toString(16).toUpperCase()+itemId(item);
    stamp+='|'+fingerprint(item);
    count+=qty;total+=qty*cents(item);
  }
  const code=count>1?'ZL1-'+body+'-'+cartHash(body+stamp):lines[0]?.item.command||'';
  return {count,price:total/100,code};
}
const cartKey='mooniverse:cart:v1';
const cart=new Map(), controls=new Map();
let restored=false, needsReview=false, cartRevision=0;
const order=()=>orderFor([...cart.values()]);
const qtyOf=item=>cart.get(item.code)?.qty||0;
function restoreCart(){
  if(restored)return;
  restored=true;
  try{
    const saved=JSON.parse(sessionStorage.getItem(cartKey));
    if(!Array.isArray(saved?.lines))return;
    needsReview=!!saved.needsReview;
    for(const entry of saved.lines.slice(0,cartLimit)){
      const {code,qty,stamp}=entry;
      const item=events.find(e=>e.code===code && e.price>=minimum);
      if(!item||!Number.isInteger(qty)||qty<1||order().count+qty>cartLimit){needsReview=true;continue}
      if(stamp!==fingerprint(item))needsReview=true;
      cart.set(code,{item,qty});
    }
  }catch{}
}
function reconcileCart(){
  restoreCart();
  for(const [code,line] of cart){
    const item=events.find(e=>e.code===code);
    if(!item||item.price<minimum){
      needsReview=true;cart.delete(code);
    }else{
      if(fingerprint(item)!==fingerprint(line.item))needsReview=true;
      line.item=item;
    }
  }
  if(needsReview && !byId('cart').open)toast('Каталог обновился. Проверь состав и цены в корзине.');
  updateCart();
}
function changeQty(item,delta){
  if(!events.includes(item)||item.price<minimum)return;
  if(delta>0&&order().count>=cartLimit)return;
  const qty=qtyOf(item)+delta;
  if(qty>0)cart.set(item.code,{item,qty});
  else cart.delete(item.code);
  if(!cart.size)needsReview=false;
  clearSelection();
  updateCart();
}
function action(label,svg,run){
  const b=document.createElement('button');
  b.type='button';b.title=label;b.setAttribute('aria-label',label);
  b.innerHTML=icon(svg);b.onclick=run;
  return b;
}
function stepper(item,onCard){
  const box=document.createElement('div');
  box.className='stepper';
  const down=action('Уменьшить · '+item.name,'subtract',()=>changeQty(item,-1));
  const number=document.createElement('b');
  const up=action('Добавить ещё · '+item.name,'add',()=>changeQty(item,1));
  const add=action('В корзину · '+item.name,'basket',()=>changeQty(item,1));
  add.append('В корзину');add.className='addCart';
  box.append(add,down,number,up);
  const update=count=>{
    const qty=qtyOf(item);
    number.textContent=qty;
    add.hidden=!!qty;
    down.hidden=number.hidden=up.hidden=!qty;
    up.disabled=add.disabled=count>=cartLimit;
    const tile=box.closest('.tile');
    if(tile)tile.classList.toggle('chosen',!!qty);
  };
  if(onCard)controls.set(item.code,update);
  update(order().count);
  return box;
}
function lineFor({item,qty}){
  const line=document.createElement('div');
  line.className='cartLine';
  const thumb=document.createElement('span');
  thumb.className='thumb';thumb.append(paintFor(item));
  const name=document.createElement('div');
  const title=document.createElement('b');
  title.textContent=item.name;
  const price=document.createElement('small');
  price.textContent=rub(item.price)+' × '+qty;
  name.append(title,price);
  const cost=document.createElement('b');
  cost.className='lineTotal';cost.textContent=rub(qty*cents(item)/100);
  const remove=action('Убрать · '+item.name,'close',()=>changeQty(item,-qty));
  remove.className='removeItem';
  line.append(thumb,name,stepper(item,false),cost,remove);
  return line;
}
function setCheckout(){
  const {count,price,code}=order();
  const multi=count>1;
  const collision=multi&&[...cart.values()].some(({item})=>events.filter(e=>itemId(e)===itemId(item)).length!==1);
  const offline=!byId('sync').hidden;
  const block=offline||collision||needsReview||!count;
  const warning=offline?'Дождись обновления цен. Перед оплатой проверь корзину ещё раз.':
    collision?'У двух карточек одинаковый идентификатор. Выбери их отдельными донатами.':
    needsReview?'Каталог изменился. Проверь состав и цены. После подтверждения скопируй данные заново.':'';
  byId('cartNotice').hidden=!warning;
  byId('cartNotice').textContent=warning;
  byId('confirmCart').hidden=!needsReview||offline||collision||!count;
  byId('checkout').hidden=block;
  byId('copyCode').disabled=byId('copyTotal').disabled=block;
  byId('cartTotal').textContent=rub(price);
  byId('cartAmountHint').textContent=amountHint(price)+' · RUB';
  byId('cartMessage').hidden=!code;
  byId('cartLabel').textContent=multi?'Вставь код в начало сообщения':'Вставь команду в начало сообщения';
  byId('cartCode').textContent=block?'—':code;
  byId('orderExplain').textContent=multi?'Без кода может сработать другое событие. После кода можно добавить текст через пробел.':
    code?'После команды можешь добавить текст через пробел.':'Для одного события достаточно точной суммы. Сообщение можно оставить пустым.';
  byId('checkoutLabel').textContent=multi?'Скопировать код и открыть DonateX':code?'Скопировать команду и открыть DonateX':'Скопировать сумму и открыть DonateX';
  const link=byId('checkout');
  if(block)link.removeAttribute('href');
  else link.href=multi?'https://donatex.gg/donate/mooniverse?amount='+price+'&currency=RUB':linkFor([...cart.values()][0].item);
}
function updateCart(){
  ++cartRevision;
  const lines=[...cart.values()];
  const {count,price}=orderFor(lines);
  try{sessionStorage.setItem(cartKey,JSON.stringify({needsReview,lines:lines.map(({item,qty})=>({code:item.code,qty,stamp:fingerprint(item)}))}))}catch{}
  for(const update of controls.values())update(count);
  byId('cartCount').textContent=byId('barCount').textContent=count;
  byId('barTotal').textContent=rub(price);
  byId('cartBar').hidden=!count;
  document.body.classList.toggle('hasCart',!!count);
  byId('cartLimit').textContent=count+' из '+cartLimit;
  byId('cartAnnouncement').textContent='В корзине '+count+' из '+cartLimit+' · '+rub(price);
  byId('emptyCart').hidden=!!count;
  byId('clearCart').hidden=byId('cartOrder').hidden=!count;
  const list=byId('cartItems'),top=list.scrollTop,focus=document.activeElement;
  const label=list.contains(focus)?focus.getAttribute('aria-label'):null;
  list.replaceChildren(...lines.map(lineFor));
  list.scrollTop=top;
  if(label){
    const next=[...list.querySelectorAll('button:not(:disabled)')].find(b=>b.getAttribute('aria-label')===label);
    (next||byId('closeCart')).focus({preventScroll:true});
  }
  byId('copyStatus').hidden=true;
  setCheckout();
}
async function copyOrder(amount){
  if(!byId('checkout').hasAttribute('href'))return;
  const {code,price,count}=order(),value=amount?String(price):code;
  const id=++cartRevision;
  let copied=false;
  try{await navigator.clipboard.writeText(value);copied=true}catch{}
  if(id!==cartRevision)return;
  const out=byId('copyStatus');
  out.hidden=false;out.classList.toggle('failed',!copied);
  out.textContent=copied?(amount?'Сумма скопирована. '+amountHint(price)+' в DonateX.':
    (count>1?'Код скопирован. ':'Команда скопирована. ')+'Вставь в поле «Сообщение» в DonateX.'):
    'Браузер заблокировал копирование. Перенеси вручную — '+value;
}
byId('openCart').onclick=byId('cartBar').onclick=()=>{setCheckout();byId('cart').showModal()};
byId('closeCart').onclick=byId('browse').onclick=()=>byId('cart').close();
byId('cart').onclick=e=>{
  if(e.target!==byId('cart'))return;
  const r=e.target.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();
};
byId('clearCart').onclick=()=>{cart.clear();needsReview=false;updateCart()};
byId('confirmCart').onclick=()=>{needsReview=false;updateCart()};
byId('copyCode').onclick=()=>copyOrder(false);
byId('copyTotal').onclick=()=>copyOrder(true);
byId('checkout').onclick=ev=>{
  if(ev.currentTarget.hidden||!ev.currentTarget.hasAttribute('href')){ev.preventDefault();return}
  copyOrder(!order().code);
};
// ZoneLink publishes stable v1 art slots. Give related actions their own
// illustrations without changing the catalog or the viewer's order code.
const customArt=new Map();
function artSlots(sheet,first,...codes){
  codes.forEach((code,i)=>customArt.set(code,[sheet,first+i]));
}
artSlots('beasts',13,'pseudodog_normal','psy_dog_normal','flesh_normal');
artSlots('effects',9,'ct_anomalies_zharka','ct_anomalies_elektra','ct_anomalies_tramplin',
  'ct_anomalies_solyanka','ct_delete_anomalies','gear_plus','gear_minus');
artSlots('supplies',0,'bandage','medkit','medkit_army','antirad','bread','kolbasa','conserva',
  'mineral_water','energy_drink','vodka','heal','stamina','blind','drop_bag','extra_scatter','shield');
function illustration({art,tile,code}){
  const override=customArt.get(code)||customArt.get(code.replace(/_[0-9]+$/,''));
  if(override)return override;
  switch(art){
    case 'mutants':return tile<13?['beasts',tile]:['effects',[12,10,11][tile-13]];
    case 'zone':return tile<9?['factions',tile]:['effects',tile-9];
    case 'items':return ['gear',tile];
    case 'drop_weapon':return ['effects',7];
    case 'wasd_mode':return ['effects',8];
  }
}
// Bias the wide preview towards the head or object. The smaller cart
// thumbnail uses the same scene and its own center crop.
const focus={
  beasts:[45,0,20,20,0,45,5,0,50,5,15,0,0,45,55,35],
  factions:[36,57,51,25,44,40,44,32,48],
  gear:[53,51,58,50,55,50,50,0,22,47,45,50,15,48,70,23],
  effects:[32,40,49,39,50,50,48,65,58,48,61,44,55,40,50,58]
};
function paintFor(e){
  const [sheet,n]=illustration(e),cols=sheet==='factions'?3:4;
  const image=document.createElement('span');
  image.className='paint '+sheet;
  image.style.backgroundPosition=(n%cols)*100/(cols-1)+'% '+Math.floor(n/cols)*100/(cols-1)+'%';
  image.style.setProperty('--focus',(focus[sheet]?.[n]??50)+'%');
  if(e.art==='wasd_mode'){
    image.innerHTML='<span class="keys" aria-hidden="true"><kbd>W</kbd><kbd>D</kbd><kbd>A</kbd><kbd>S</kbd></span>';
  }
  return image;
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
  link.innerHTML='<span class="art">'+
    '<span class="groupTag g'+e.group+'">'+icon(icons[e.group])+groups[e.group]+'</span></span>'+
    '<span class="caption"><span class="title"></span></span>';
  link.querySelector('.art').prepend(paintFor(e));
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
    cp.className='copyPrice';
    const price=document.createElement('span');
    price.className='cost';price.textContent=amount;
    cp.innerHTML=icon('copy');cp.prepend(price);
    cp.title=copyTitle;
    cp.setAttribute('aria-label',copyTitle+' · '+(e.command||amount));
    cp.onclick=()=>pick(e,true);
    meta.append(cp,stepper(e,true));
    tile.classList.toggle('chosen',!!qtyOf(e));
  }else{
    const note=document.createElement('span');
    note.className='minimum';
    note.textContent='Мин. 100 ₽';
    const cost=document.createElement('span');
    cost.className='cost';cost.textContent=amount;
    meta.append(note,cost);
  }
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
  controls.clear();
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
    'Нажми на карточку для одного события или собери несколько в корзине за один донат.';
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
  reconcileCart();
  help();
  render();
}

function notice(text,retry=false){
  byId('sync').hidden=!text;
  byId('syncText').textContent=text;
  byId('refresh').hidden=!retry;
  setCheckout();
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
byId('cartLimit').textContent='0 из '+cartLimit;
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
