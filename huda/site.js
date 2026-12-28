const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const on=(l,i)=>l.forEach((x,n)=>x.classList.toggle('on',n===i));
const day=$('.day'),st=$('.st'),skies=$$('.sky img'),tx=$$('.tx>div'),sh=$$('.g>.ph .sh'),tm=$$('.tm button'),hero=$('.hero img');
const K=[[1,0,0,0],[0,1,0,0],[0,1,.55,0],[0,0,1,0],[0,0,1,1]];let cur=-1;
function tick(){const y=scrollY,h=innerHeight;if(!still&&y<innerWidth*1.2)hero.style.transform='translateY('+y*.12+'px)';
 const r=day.getBoundingClientRect(),p=Math.max(0,Math.min(4.999,(-r.top/(r.height-h))*5)),i=Math.floor(p),f=p-i,j=Math.min(4,i+1),m=Math.max(0,(f-.72)/.28);
 skies.forEach((s,n)=>s.style.opacity=n===0?1:Math.max(K[i][n]*(1-m)+K[j][n]*m,0));
 const a=i;if(a!==cur){cur=a;on(tx,a);on(sh,a);on(tm,a);tm.forEach((b,n)=>b.setAttribute('aria-current',n===a));st.classList.toggle('k',a>=4)}}
addEventListener('scroll',tick,{passive:true});addEventListener('resize',tick);tick();
tm.forEach((b,n)=>b.onclick=()=>{const t=day.getBoundingClientRect().top+scrollY;scrollTo({top:t+(day.offsetHeight-innerHeight)*(n+.3)/5})});
const ws=$$('.ar button'),mw=$('.w b');let wi=5,tmr;function word(n){wi=n;on(ws,n);mw.textContent=ws[n].dataset.m}
ws.forEach((b,n)=>b.onclick=()=>{clearInterval(tmr);word(n)});
if(!still)new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){o.disconnect();word(0);tmr=setInterval(()=>word((wi+1)%ws.length),1500)}},{threshold:.6}).observe($('.ar'));
const ib=$$('.ic button'),ts=$$('.main .sh');ib.forEach((b,n)=>b.onclick=()=>{on(ib,n);on(ts,n);ib.forEach((x,m)=>x.setAttribute('aria-pressed',m===n));$('.th').style.setProperty('--tb',b.dataset.b)});

const zk=$('.zk'),zt=$('text',zk),za=$('path',zk),zc=$$('circle',zk).slice(1);let zn=13;
zk.onclick=()=>{zn=zn%33+1;const a=zn/33*2*Math.PI-Math.PI/2,x=(78+58*Math.cos(a)).toFixed(2),y=(78+58*Math.sin(a)).toFixed(2);zt.textContent=zn;za.setAttribute('d',zn===33?'M78 20A58 58 0 1 1 77.9 20':`M78 20A58 58 0 ${zn>16?1:0} 1 ${x} ${y}`);zc.forEach(c=>{c.setAttribute('cx',x);c.setAttribute('cy',y)})};
$$('.pr').forEach(g=>{const f=()=>g.setAttribute('aria-pressed',g.getAttribute('aria-pressed')!=='true');g.onclick=f;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f()}}});
