import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const js = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
const source = js.slice(js.indexOf('function shopRaces('), js.indexOf('// Remove every game overlay'))
  + js.slice(js.indexOf('function hud('), js.indexOf('// ---------- 2. PLAY: the spell book'));
function fixture(frozen=false, wallet=4){
  const events=[];
  const h=(tag,attrs,...children)=>({
    tag,attrs,children:children.flat(Infinity).filter(x=>x!=null),dataset:{},
  });
  const me={id:'player',name:'Тест',hp:20,score:6,shield:3,shop:[{id:'one'}],legend:null,coins:wallet,frozen};
  const g={players:[me],marketDeckCount:22,night:2,round:3,income:1,refreshCost:1,races:['test']};
  const A={me,ownedRace:{test:2},wallet,screen:'shop'};
  const ctx=vm.createContext({
    h, g,A,lastCoins:0,SHIELD_HINT:'Щит', CARD_BY_ID:{one:{race:'neutral',name:'Карта 1'},wild:{race:'neutral',name:'Дикая магия'}},
    RACES:{test:{color:'#abcdef',name:'Лешие',desc:'Описание',icon:'✧'}},
    raceGlyph:()=>'', modal:n=>{ctx.openModal=n;}, analyze:()=>A, iconsBtn:()=>null, phaseSteps:()=>null,
    document:{querySelector(){return null;}},
    store:{game:g}, sound:{play(){}}, send:(...x)=>events.push(x), toast(){}, zoomCard(){},
    effCost:(_g,_m,id)=>id==='wild'?3:2, grimArt:x=>x, humanoid:()=>'', cardEl:()=>h('div',{class:'card'}),
    touchCard:x=>x, avatarHTML:()=>'', heartGem:()=>h('span',{class:'hp-gem'}), hpBar:()=>h('div',{class:'hp'}),
    playerBadges:()=>h('div',{class:'badges'}), mePiles:(_m,score=true)=>h('div',{class:'me-piles'},score?h('div',{class:'score-chip'}):null),
  });
  vm.runInContext(source+'\nthis.view = shopScreen(g,A); this.playHud = hud(g,A); this.top = topBar(g,A);',ctx);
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
  assert.equal(price.children[0].children[0],2);
  assert.match(price.attrs['aria-label'],/Купить «Карта 1» за 2/);
  price.attrs.onclick();
  assert.equal(f.events.map(e=>e[1].type).join(','),'refresh,freeze,buy');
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
  assert.ok(at(f.playHud,'hp'));
});

test('races are behind the info control and the night is not printed in the shop header',()=>{
  const f=fixture();
  const info=at(f.top,'shop-info-btn');
  assert.equal(info.attrs['aria-label'],'Расы этой партии');
  assert.equal(at(f.top,'rc-night'),null);
  info.attrs.onclick();
  assert.ok(at(f.ctx.openModal,'shop-race-detail'));
  assert.equal(at(f.ctx.openModal,'rm-chip').children[1].children[0],'Лешие');
});
