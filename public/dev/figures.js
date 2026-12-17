import { casterModelHTML } from '../js/caster-model.js';

const defaults=[['Волк','c:wolf.crown.0.1'],['Кикимора','c:fey.witch.1.1'],
  ['Заяц','c:hare.none.4.4'],['Леший','c:elf.hood.3.2'],['Сова','a6']];
const root=document.querySelector('#preview');
function activate(selected){
  [...root.children].forEach((seat,i)=>{
    const active=i===selected;
    seat.classList.toggle('current',active);
    seat.querySelector('button').setAttribute('aria-pressed',String(active));
    seat.querySelector('.caster-body').innerHTML=casterModelHTML(defaults[i][1],(2-i)*.15,active);
  });
}
for(const [i,[name]] of defaults.entries()){
  const seat=document.createElement('div');seat.className='caster';
  seat.innerHTML='<div class="caster-figure"><div class="caster-body"></div></div><button type="button" class="caster-plate"></button>';
  const button=seat.querySelector('button');button.textContent=name;button.addEventListener('click',()=>activate(i));
  root.append(seat);
}
activate(0);
