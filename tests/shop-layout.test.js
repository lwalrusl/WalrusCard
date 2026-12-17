import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const js = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
const source = js.slice(js.indexOf('const STEP_ICON'), js.indexOf('// Everything secondary'))
  + js.slice(js.indexOf('function shopRaces('), js.indexOf('// Remove every game overlay'))
  + js.slice(js.indexOf('function mePiles('), js.indexOf('// ---------- 2. PLAY (my hand'))
  + js.slice(js.indexOf('function prepHud('), js.indexOf('// ---------- 2. PLAY: the spell book'));
function fixture(frozen=false, wallet=4){
  const events=[];
  const h=(tag,attrs,...children)=>({
    tag,attrs,children:children.flat(Infinity).filter(x=>x!=null),dataset:{}, listeners:{},
    setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,f){this.listeners[k]=f;},
    classList:{contains:(k)=>attrs.class?.split(' ').includes(k)},click(){this.onclick?.();},
  });
  const me={id:'player',name:'Тест',hp:20,score:6,shield:3,deckCount:5,discardTop:'one',discardCount:2,shop:[{id:'one'}],legend:null,coins:wallet,frozen};
  const g={players:[me,{id:'bot',name:'Бот',hp:15,score:2,step:'ready'}],order:['bot','player'],first:'bot',phase:'playing',stage:'prep',marketDeckCount:22,night:2,round:3,income:1,refreshCost:1,races:['test']};
  const A={me,ownedRace:{test:2},wallet,screen:'shop'};
  const ctx=vm.createContext({
    h, g,A,lastCoins:0,SHIELD_HINT:'Щит', CARD_BY_ID:{one:{race:'neutral',name:'Карта 1'},wild:{race:'neutral',name:'Дикая магия'}},
    RACES:{test:{color:'#abcdef',name:'Лешие',desc:'Описание',icon:'✧'}},
    raceGlyph:()=>'', modal:n=>{ctx.openModal=n;}, analyze:()=>A, iconsBtn:()=>null, phaseSteps:()=>null,
    document:{querySelector(){return null;}},
    store:{game:g}, sound:{play(){}}, send:(...x)=>events.push(x), toast(){}, zoomCard(){},
    effCost:(_g,_m,id)=>id==='wild'?3:2, grimArt:x=>x, humanoid:()=>'', cardEl:(_id,opts)=>h('div',{class:'card '+opts.cls}),
    touchCard:(el,opts)=>Object.assign(el,{touch:opts}), avatarHTML:()=>'', cardBackHTML:()=>'', cardArt:()=>h('div',{class:'card-art'}),
    playerBadges:()=>h('div',{class:'badges'}), deckModal(){},discardModal(){}, casterDetails:(id)=>{ctx.detailsId=id;},
  });
  vm.runInContext(source+"\nthis.view = shopScreen(g,A); this.bookHud = prepHud(g,A); this.bookOrder=prepOrder(g,A); this.top = topBar(g,A); this.bookTop=topBar(g,{...A,screen:'play'}); this.circleTop=topBar(g,{...A,screen:'circle'});",ctx);
  return {events,ctx,...ctx};
}
function at(el,cls){
  if(el?.attrs?.class?.split(' ').includes(cls))return el;
  if(el&&typeof el==='object')for(const c of el.children){const found=at(c,cls);if(found)return found;}
  return null;
}
test('shop tools keep their original actions, refresh cost and pressed state',()=>{
  const f=fixture(true);
  const end=at(f.view,'shop-end'), actions=at(end,'stall-actions');
  assert.ok(at(end,'leave-shop'));
  assert.equal(at(f.view,'stall-head'),null);
  assert.equal(at(f.view,'hint-line'),null);
  const refresh=at(actions,'refresh'), freeze=at(actions,'freeze');
  assert.equal(at(refresh,'shop-refresh-cost').children[0],'1 🪙');
  assert.equal(refresh.attrs.disabled,false);
  assert.equal(freeze.attrs['aria-pressed'],'true');
  assert.equal(freeze.children.length,1);
  assert.equal(freeze.attrs['aria-label'],'Разморозить');
  refresh.attrs.onclick(); freeze.attrs.onclick();
  const price=at(f.view,'price-plate');
  assert.equal(price.tag,'span');
  assert.equal(price.children[1].children[0],2);
  assert.match(price.children[0].attrs.html,/<circle cx="12" cy="12" r="2.7"/);
  assert.equal(price.attrs.onclick,undefined);
  const card=at(f.view,'shop-card');
  assert.match(card.attrs['aria-label'],/Купить «Карта 1» за 2/);
  card.onclick();
  card.touch.onTap();
  assert.equal(f.events.map(e=>e[1].type).join(','),'refresh,freeze,buy');
  card.touch.onDrop();
  card.listeners.keydown({key:'Enter',preventDefault(){},stopPropagation(){}});
  assert.equal(f.events.filter(e=>e[1].type==='buy').length,3);
  assert.equal(at(fixture(false,0).view,'refresh').attrs.disabled,true);
});
test('shop keeps the heart, shield and score area without the redundant HP bar',()=>{
  const f=fixture();
  const hud=at(f.view,'hud');
  const stats=at(hud,'shop-stats');
  assert.deepEqual(stats.children.slice(0,3).map(n=>n.children[1].children[0]),[20,4,6]);
  assert.ok(at(hud,'me-piles'));
  assert.equal(at(hud,'score-chip'),null);
  assert.ok(at(hud,'shop-shield'));
  assert.equal(at(hud,'hp'),null);
  assert.ok(at(f.bookHud,'prep-hud'));
  assert.ok(at(f.bookHud,'shop-stats'));
  for(const key of ['deck-pile','discard-pile'])assert.ok(at(at(hud,key),'pile-thumb'));
  assert.ok(at(at(hud,'discard-pile'),'card-art'));
});

test('races are behind the info control and the night is not printed in the shop header',()=>{
  const f=fixture();
  for (const header of [f.top,f.bookTop,f.circleTop]){
    assert.ok(at(header,'match-top'));
    assert.ok(at(header,'shop-info-btn'));
    assert.equal(at(header,'p-strip'),null);
  }
  const info=at(f.top,'shop-info-btn');
  assert.equal(info.attrs['aria-label'],'Расы этой партии');
  assert.equal(at(f.top,'rc-night'),null);
  info.attrs.onclick();
  assert.ok(at(f.ctx.openModal,'shop-race-detail'));
  assert.equal(at(f.ctx.openModal,'rm-chip').children[1].children[0],'Лешие');
});

test('shop and book show the server turn order with no redundant flag',()=>{
  const f=fixture();
  for(const order of [at(f.view,'prep-order'),f.bookOrder]){
    const strip=at(order,'p-strip');
    assert.deepEqual(strip.children.map(n=>n.attrs['data-mini']),['bot','player']);
    assert.match(strip.children[0].attrs.title,/^1\. Бот/);
    assert.equal(at(strip,'m-first'),null);
  }
  assert.equal(at(f.top,'p-strip'),null);
});

test('avatar opens player details and only active negative effects share the stat row',()=>{
  const f=fixture();
  const hud=at(f.view,'prep-hud');
  assert.equal(at(hud,'badges'),null);
  assert.equal(at(hud,'prep-effect'),null);
  at(hud,'prep-avatar').attrs.onclick();
  assert.equal(f.ctx.detailsId,'player');
  f.ctx.A.me.rot=3;
  f.ctx.A.me.hexed=true;
  const affected=vm.runInContext('prepHud(g,A)',f.ctx);
  const effects=at(affected,'shop-stats').children.filter(n=>n.attrs.class.split(' ').includes('prep-effect'));
  assert.equal(effects.length,2);
  assert.match(effects[0].attrs.title,/Гниль: 3/);
  assert.match(effects[1].attrs.title,/Сглаз/);
});
