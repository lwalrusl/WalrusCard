const m=document.getElementById('modes'),pips=[...document.querySelectorAll('#pips i')],cta=document.getElementById('cta');
const labels=['В бой!','Создать комнату','Искать','Ввести код'];
let cur=0;
const go=(i)=>m.scrollTo({left:((i+4)%4)*m.clientWidth,behavior:'smooth'});
document.querySelector('.arrow.l').onclick=()=>go(cur-1);
document.querySelector('.arrow.r').onclick=()=>go(cur+1);
m.addEventListener('scroll',()=>{const i=Math.round(m.scrollLeft/m.clientWidth);if(i!==cur){cur=i;pips.forEach((p,k)=>p.classList.toggle('on',k===i));cta.textContent=labels[i];}},{passive:true});
