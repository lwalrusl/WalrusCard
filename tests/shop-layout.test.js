import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const js = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
const source = js.slice(js.indexOf('function hud('), js.indexOf('// ---------- 2. PLAY: the spell book'));
function fixture(frozen=false, wallet=4){
  const events=[];
  const h=(tag,attrs,...children)=>({
    tag,attrs,children:children.flat(Infinity).filter(x=>x!=null),dataset:{},
  });
  const me={id:'player',name:'Тест',hp:20,shield:3,shop:[{id:'one'}],legend:null,coins:wallet,frozen};
  const g={players:[me],marketDeckCount:22,income:1,refreshCost:1,races:[]};
  const A={me,ownedRace:{},wallet};
  const ctx=vm.createContext({
    h, g,A,lastCoins:0,SHIELD_HINT:'Щит', CARD_BY_ID:{one:{race:'neutral'},wild:{race:'neutral'}},
    document:{querySelector(){return null;}},
    store:{game:g}, sound:{play(){}}, send:(...x)=>events.push(x), toast(){}, zoomCard(){},
    effCost:(_g,_m,id)=>id==='wild'?3:2, grimArt:x=>x, humanoid:()=>'', cardEl:()=>h('div',{class:'card'}),
    touchCard:x=>x, avatarHTML:()=>'', heartGem:()=>h('span',{class:'hp-gem'}), hpBar:()=>h('div',{class:'hp'}),
    playerBadges:()=>h('div',{class:'badges'}), mePiles:()=>h('div',{class:'me-piles'}),
  });
  vm.runInContext(source+'\nthis.view = shopScreen(g,A); this.playHud = hud(g,A);',ctx);
  return {events,...ctx};
}
function at(el,cls){
  if(el?.attrs?.class?.split(' ').includes(cls))return el;
  if(el&&typeof el==='object')for(const c of el.children){const found=at(c,cls);if(found)return found;}
  return null;
}
test('shop tools keep their original actions, refresh cost and pressed state',()=>{
  const f=fixture(true);
  const head=at(f.view,'stall-head'), actions=at(head,'stall-actions');
  assert.equal(at(f.view,'hint-line'),null);
  const refresh=at(actions,'refresh'), freeze=at(actions,'freeze');
  assert.equal(at(refresh,'shop-refresh-cost').children[0],'1 🪙');
  assert.equal(refresh.attrs.disabled,false);
  assert.equal(freeze.attrs['aria-pressed'],'true');
  assert.equal(freeze.children.length,1);
  assert.equal(freeze.attrs['aria-label'],'Разморозить');
  refresh.attrs.onclick(); freeze.attrs.onclick();
  at(f.view,'price-plate').attrs.onclick();
  assert.equal(f.events.map(e=>e[1].type).join(','),'refresh,freeze,buy');
  assert.equal(at(fixture(false,0).view,'refresh').attrs.disabled,true);
});
test('shop keeps the heart, shield and score area without the redundant HP bar',()=>{
  const f=fixture();
  const hud=at(f.view,'hud');
  assert.ok(at(hud,'hp-gem'));
  assert.ok(at(hud,'shop-shield'));
  assert.equal(at(hud,'hp'),null);
  assert.ok(at(f.playHud,'hp'));
});
