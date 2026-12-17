import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const js = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const source = js.slice(js.indexOf('const HOME_SIGILS'), js.indexOf('function questsModal()'));
const h = (tag, attrs, ...children) => ({
  tag, attrs, children: children.flat(Infinity).filter(x=>x!=null),
  append(...nodes) {this.children.push(...nodes);},
  replaceChildren(...nodes) {this.children=nodes;},
});
const withClass = (root,name) => {
  if(typeof root!=='object'||!root)return null;
  if(root.attrs.class?.split(' ').includes(name))return root;
  for(const c of root.children){const found=withClass(c,name);if(found)return found;}
  return null;
};
function menu(giftReady){
  const events=[], store={user:{avatar:'a4',name:'Тест',wins:3,gems:25,giftReady}};
  const ctx=vm.createContext({
    h,store,homeTab:'play',SECTIONS:{changelog:'История изменений'},logout(){},goHome(){},
    avatarHTML: () => '<svg></svg>', profileModal: () => events.push('profile'),
    questsModal: () => events.push('quests'), openMenu: () => events.push('settings'),
    api: async (path) => {
      events.push(path);
      if(path==='/quests')return {quests:[{done:true},{done:false},{done:true}]};
      if(path==='/daily')return {user:{...store.user,giftReady:false,gems:28},gift:3};
      return {online:0,rooms:[]};
    },
    sound:{play(){}},toast(){},setScreen: (n)=>{ctx.screen=n;},send(){},
  });
  vm.runInContext(source+'\nmainMenu(); this.oldGear=gearBtn(); this.oldGems=gemsChip();',ctx);
  return {ctx,events,store};
}

test('main menu keeps profile, balance, settings and live quest progress', async () => {
  const {ctx,events}=menu(true);
  await Promise.resolve();
  const header = withClass(ctx.screen,'mm-top');
  withClass(header,'mm-me').attrs.onclick();
  withClass(header,'mm-settings').attrs.onclick();
  assert.ok(withClass(header,'mm-gems'));
  assert.ok(events.includes('profile'));
  assert.ok(events.includes('settings'));
  const quests=withClass(ctx.screen,'mm-rituals').children[0];
  quests.attrs.onclick();
  assert.ok(events.includes('quests'));
  assert.equal(withClass(quests,'mm-quest-progress').textContent,'2/3');
  assert.match(ctx.oldGear.attrs.class,/btn-icon/);
  assert.equal(ctx.oldGems.attrs.class,'gems');
});

test('gift still calls the same endpoint, refreshes the balance and then becomes passive', async () => {
  const {ctx,events,store}=menu(true);
  const gift=withClass(ctx.screen,'mm-rituals').children[1];
  assert.equal(gift.tag,'button');
  await gift.attrs.onclick();
  assert.ok(events.includes('/daily'));
  assert.equal(store.user.gems,28);
  assert.equal(withClass(ctx.screen,'mm-rituals').children[1].tag,'div');
  assert.equal(withClass(menu(false).ctx.screen,'mm-rituals').children[1].tag,'div');
});
