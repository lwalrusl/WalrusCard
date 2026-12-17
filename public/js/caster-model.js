import { parseAvatar, AV_COLORS, AV_HAIR } from '../../shared/avatar.js';

// Small render-only 3D meshes, projected to SVG. No WebGL context, timers or asset loads.
const FIT = {
  a1: ['seal', '#547784'], a2: ['cat', '#9d6c40'], a3: ['frog', '#527443'],
  a4: ['fox', '#9d4b37'], a5: ['bear', '#745341'], a6: ['owl', '#77635c'],
  a7: ['penguin', '#556383'], a8: ['dragon', '#46694b'], a9: ['unicorn', '#a16c8c'],
  a10: ['robot', '#487383'], a11: ['ghost', '#7382a5'], a12: ['cat', '#996831'],
  a13: ['seal', '#7d6541'], a14: ['unicorn', '#82628d'],
};
const SKIN = {
  human:'#d29e83', elf:'#a6a87c', orc:'#b8756e', dwarf:'#ce9972', fey:'#8ca47a',
  wolf:'#90919a', fox:'#c16d49', bear:'#906747', tiger:'#ca8d45', hare:'#b4aaa5',
  lion:'#c39a62', owl:'#aa8b7b', squirrel:'#b68158', seal:'#aab9ba', cat:'#bc8a61',
  frog:'#91ab75', penguin:'#b3c2c8', dragon:'#7d9d70', unicorn:'#c0b7bc',
  robot:'#b7c8ca', ghost:'#c1d3e2',
};
const brass='#e1b979', black='#251c20', fire='#ffb85b';
const cache = new Map();
const clamp = (x,l,h) => Math.max(l, Math.min(h,x));
const scale = (hex, light) => '#' + [1,3,5].map(i =>
  clamp(Math.round(parseInt(hex.slice(i,i+2),16) * light),0,255).toString(16).padStart(2,'0')).join('');

function figureMesh(info, active) {
  const mesh = [];
  const face = (pts,c) => mesh.push({pts,c});
  // y is height, +z is forward. Each ring is [height,width radius,depth radius].
  function solid(x,z,rings,color,sides=8) {
    const ring = ([y,rx,rz]) => Array.from({length:sides},(_,i) => {
      const t = (i+.5)*Math.PI*2/sides;
      return [x+Math.cos(t)*rx,y,z+Math.sin(t)*rz];
    });
    const rr = rings.map(ring);
    face(rr[0],color);
    for(let k=1;k<rr.length;k++) for(let i=0;i<sides;i++){
      const n=(i+1)%sides;
      face([rr[k-1][i],rr[k-1][n],rr[k][n],rr[k][i]],color);
    }
    face(rr.at(-1),color);
  }
  const cap=scale(info.coat,.69),skin=SKIN[info.kind]||SKIN.human;
  solid(0,0,[[.02,.47,.35],[.13,.53,.39],[.21,.46,.34]],'#665351');
  solid(0,0,[[.21,.45,.28],[.29,.49,.30],[.79,.31,.23],[1.10,.36,.25],[1.24,.19,.16]],info.coat);
  solid(0,.255,[[.24,.07,.07],[.88,.085,.075],[1.08,.12,.06]],cap,6);
  solid(0,.28,[[.80,.05,.04],[.86,.075,.05],[.93,.05,.04]],brass,6);
  for(const x of [-.30,.30]) {
    const raised=active&&x>0?.16:0;
    solid(x,.16,[[.62+raised,.105,.12],[.99,.13,.14],[1.12,.08,.09]],cap,6);
    solid(x,.25,[[.57+raised,.067,.067],[.76+raised,.076,.067]],skin,6);
  }
  const armored=info.hat==='helmet'||info.hat==='plume'||info.hat==='horns'||info.hat==='lamp';
  const hood=info.hat==='hood'||info.hat==='kerchief'||info.kind==='ghost';
  solid(0,-.045,[[1.10,.16,.17],[1.34,.28,.24],[1.66,.25,.23],[1.75,.11,.13]],hood?cap:info.hair);
  solid(0,.09,[[1.16,.11,.12],[1.28,.21,.18],[1.56,.23,.18],[1.66,.145,.12]],skin);
  if(['fox','wolf','cat','tiger','lion','squirrel','bear','seal','hare','penguin','owl','dragon','unicorn'].includes(info.kind)) {
    const beak=['penguin','owl'].includes(info.kind);
    solid(0,.25,[[1.24,.07,.07],[1.34,.127,.10],[1.41,.10,.08]],beak?brass:scale(skin,1.14),6);
    if(!beak)solid(0,.343,[[1.35,.055,.022],[1.40,.065,.023]],black,6);
  }
  for(const x of [-.10,.10]){
    solid(x,.258,[[1.435,.031,.023],[1.489,.029,.026]],black,6);
    solid(x-.007,.280,[[1.459,.012,.014],[1.48,.012,.012]],active?fire:'#f3d9b3',6);
  }
  const ears=['elf','orc','fox','wolf','cat','tiger','lion','hare','bear','squirrel','owl','dragon','unicorn'];
  if(ears.includes(info.kind))for(const x of [-.18,.18]){
    const tall=info.kind==='hare'?.35:info.kind==='bear'?.11:.19;
    solid(x,0,[[1.49,.088,.083],[1.66,.092,.070],[1.66+tall,.025,.023]],skin,5);
  }
  if(armored) {
    solid(0,.009,[[1.56,.26,.23],[1.68,.275,.24],[1.79,.20,.18],[1.83,.11,.13]],'#9b8982');
    if(info.hat==='horns'||info.hat==='plume')for(const x of [-.20,.20])
      solid(x,-.01,[[1.66,.065,.057],[1.83,.057,.044],[1.97,.012,.018]],brass,5);
  } else if (['mushroom','witch','nightcap','tophat','crown','flowers','feathers','halo'].includes(info.hat)) {
    const trim=['crown','halo','flowers'].includes(info.hat);
    solid(0,0,[[1.67,.31,.29],[1.73,.30,.275]],trim?brass:cap);
    if(info.hat!=='halo')solid(0,0,[[1.74,.22,.20],[1.86,.19,.16],[info.hat==='witch'?2.08:1.93,info.hat==='tophat'?.18:.06,.072]],trim?brass:info.coat);
  } else if (info.kind==='unicorn') {
    solid(0,.17,[[1.56,.068,.068],[1.81,.033,.036],[1.94,.009,.009]],brass,5);
  }
  // The staff remains in the same hand and position throughout the round.
  solid(.39,.27,[[.28,.032,.033],[1.17,.035,.034],[1.26,.061,.055]],'#b07951',6);
  solid(.39,.27,[[1.23,.052,.045],[1.33,.102,.094],[1.42,.082,.08],[1.49,.017,.021]],
    active?fire:'#8a674e',6);
  return mesh;
}

function renderMesh(mesh, yaw) {
  const c=Math.cos(yaw),s=Math.sin(yaw),pitch=.26,cp=Math.cos(pitch),sp=Math.sin(pitch);
  const rotate=([x,y,z])=>[x*c+z*s,(y-1.03)*cp-(z*c-x*s)*sp,(z*c-x*s)*cp+(y-1.03)*sp];
  const project=([x,y,z])=>{const k=35/(1-z*.15);return [(42+x*k).toFixed(2),(45-y*k).toFixed(2)];};
  const [tipX,tipY]=project(rotate([.39,1.44,.32]));
  const faces=mesh.map(({pts,c})=>{
    const p=pts.map(rotate), a=p[0], b=p[1], d=p[2];
    const u=b.map((v,i)=>v-a[i]),v=d.map((q,i)=>q-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const k=Math.hypot(...n)||1;
    const light=clamp(.65 + .52*Math.abs((n[0]*-.45+n[1]*.62+n[2]*.63)/k),.66,1.14);
    return {points:p.map(project).join(' '),fill:scale(c,light),depth:p.reduce((sum,q)=>sum+q[2],0)/p.length};
  }).sort((a,b)=>a.depth-b.depth);
  return '<svg class="caster-mesh" viewBox="0 0 84 87" aria-hidden="true" focusable="false">' +
    faces.map(f=>'<polygon points="'+f.points+'" fill="'+f.fill+'" stroke="'+f.fill+'" stroke-width=".34"/>').join('') +
    '<circle class="caster-staff-tip" cx="'+tipX+'" cy="'+tipY+'" r="1.8" fill="#ffce87" opacity="0"/>' + '</svg>';
}

export function casterModelHTML(code, turn=0, active=false) {
  const custom=parseAvatar(code);
  const avatarKey=custom?code:Object.hasOwn(FIT,code)?code:'a1';
  const [kind,coat]=FIT[avatarKey]||FIT.a1;
  const info=custom?{ kind:custom.kind, coat:scale(AV_COLORS[custom.outfit],.73), hair:AV_HAIR[custom.hair], hat:custom.hat }:
    {kind,coat,hair:scale(SKIN[kind],.61),hat:'none'};
  const yaw=Number.isFinite(turn)?clamp(Math.round(turn*10),-5,5):0;
  const cacheKey=avatarKey+':'+yaw+':'+Number(Boolean(active));
  if(!cache.has(cacheKey)){
    if(cache.size>=64)cache.delete(cache.keys().next().value);
    cache.set(cacheKey,renderMesh(figureMesh(info,active),.18+yaw/10));
  }
  return cache.get(cacheKey);
}
