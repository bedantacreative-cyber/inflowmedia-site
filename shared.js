/* ============================================================
   INFLOW MEDIA: SHARED JAVASCRIPT
   Runs on every page. Don't touch unless you know JS.
   ============================================================ */

/* ---- MOBILE NAV ---- */
(function(){
  const nav = document.getElementById('nav');
  if(!nav) return;
  const links = nav.querySelector('.n-links');
  const cta = nav.querySelector('.n-cta');
  if(!links) return;
  const burger = document.createElement('button');
  burger.className = 'n-burger';
  burger.setAttribute('aria-label','Toggle menu');
  burger.innerHTML = '<span></span><span></span><span></span>';
  nav.insertBefore(burger, cta || null);
  if(cta){
    const li = document.createElement('li');
    const mCta = cta.cloneNode(true);
    mCta.classList.add('n-cta-mobile');
    li.appendChild(mCta);
    links.appendChild(li);
  }
  function closeMenu(){
    burger.classList.remove('open');
    links.classList.remove('open');
    document.body.classList.remove('nav-open');
  }
  burger.addEventListener('click',()=>{
    const isOpen = links.classList.toggle('open');
    burger.classList.toggle('open',isOpen);
    document.body.classList.toggle('nav-open',isOpen);
  });
  links.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));
})();

/* ---- CURSOR ---- (retired in the light theme; only runs if a page still
   has the #cur/#curR elements AND they're visible) */
const cur = document.getElementById('cur');
const curR = document.getElementById('curR');
if(cur && curR && getComputedStyle(cur).display !== 'none'){
  let mx=0,my=0,rx=0,ry=0;
  document.addEventListener('mousemove',e=>{mx=e.clientX;my=e.clientY;cur.style.left=mx+'px';cur.style.top=my+'px'});
  (function t(){rx+=(mx-rx)*.12;ry+=(my-ry)*.12;curR.style.left=rx+'px';curR.style.top=ry+'px';requestAnimationFrame(t)})();
  document.querySelectorAll('a,button,.wc,.sc-card,.pr,.svc-row').forEach(el=>{
    el.addEventListener('mouseenter',()=>{cur.style.width='18px';cur.style.height='18px';curR.style.width='56px';curR.style.height='56px'});
    el.addEventListener('mouseleave',()=>{cur.style.width='10px';cur.style.height='10px';curR.style.width='38px';curR.style.height='38px'});
  });
}

/* ---- NAV SCROLL ---- */
const navEl=document.getElementById('nav');
if(navEl) window.addEventListener('scroll',()=>navEl.classList.toggle('sc',scrollY>60));

/* ---- SCROLL REVEAL ---- */
const ro=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting)x.target.classList.add('in')}),{threshold:.1});
document.querySelectorAll('.rv').forEach(el=>ro.observe(el));

/* ---- COUNTER ANIMATION ---- */
const co=new IntersectionObserver(e=>e.forEach(x=>{
  if(x.isIntersecting){
    const el=x.target,t=parseInt(el.dataset.t);
    let n=0;const s=t/55;
    const id=setInterval(()=>{n+=s;if(n>=t){el.textContent=t;clearInterval(id)}else el.textContent=Math.floor(n)},18);
    co.unobserve(el);
  }
}),{threshold:.5});
document.querySelectorAll('.cnt').forEach(c=>co.observe(c));

/* ---- 3D TILT on work cards ---- */
document.querySelectorAll('.wc').forEach(c=>{
  c.addEventListener('mouseenter',()=>{c.style.transition='transform .1s'});
  c.addEventListener('mousemove',e=>{
    const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
    c.style.transform=`perspective(900px) rotateY(${x*9}deg) rotateX(${-y*5}deg) scale(1.025)`;
  });
  c.addEventListener('mouseleave',()=>{c.style.transition='transform .55s cubic-bezier(.25,.46,.45,.94)';c.style.transform=''});
});

/* ---- VIDEO PLAY (YouTube embed on click) ---- */
document.querySelectorAll('.wc-play').forEach(btn=>{
  btn.addEventListener('click',e=>{
    e.stopPropagation();
    const card=btn.closest('.wc');
    const vid=card.dataset.vid;
    const idx=card.dataset.idx;
    const wrap=document.getElementById('if'+idx);
    if(!wrap||wrap.classList.contains('on'))return;
    wrap.innerHTML=`<iframe src="https://www.youtube.com/embed/${vid}?autoplay=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
    wrap.classList.add('on');
    const th=card.querySelector('.wc-th');
    if(th)th.style.opacity='0';
    btn.classList.add('gone');
  });
});

/* ---- CTA CANVAS (dandelion seeds drifting across the sky) ---- */
const ctaCv=document.getElementById('ctaCv');
if(ctaCv && !matchMedia('(prefers-reduced-motion: reduce)').matches){
  const cx=ctaCv.getContext('2d');
  let W,H,t=0,vis=false;
  const rs=()=>{W=ctaCv.width=ctaCv.offsetWidth;H=ctaCv.height=ctaCv.offsetHeight};
  rs();window.addEventListener('resize',rs);
  new IntersectionObserver(([e])=>{vis=e.isIntersecting}).observe(ctaCv);
  const seeds=Array.from({length:26},()=>({x:Math.random(),y:Math.random()*.8,v:.0004+Math.random()*.0008,r:5+Math.random()*7,p:Math.random()*6.3}));
  const seed=(x,y,r,a)=>{
    cx.globalAlpha=a;cx.strokeStyle='#fff';cx.fillStyle='#fff';cx.lineWidth=.8;
    for(let i=0;i<12;i++){const q=i/12*Math.PI*2;cx.beginPath();cx.moveTo(x,y);cx.lineTo(x+Math.cos(q)*r,y+Math.sin(q)*r);cx.stroke()}
    cx.beginPath();cx.arc(x,y,1.4,0,Math.PI*2);cx.fill();
  };
  (function lp(){
    if(vis){
      cx.clearRect(0,0,W,H);t+=.016;
      seeds.forEach(s=>{
        s.x+=s.v;if(s.x>1.05){s.x=-.05;s.y=Math.random()*.8}
        seed(s.x*W,(s.y+Math.sin(t*.8+s.p)*.02)*H,s.r,.5);
      });
    }
    requestAnimationFrame(lp)})();
}

/* ---- SERVICE CARDS: cursor-follow glow ---- */
document.querySelectorAll('.tier-card').forEach(card=>{
  card.addEventListener('mousemove',e=>{
    const r=card.getBoundingClientRect();
    card.style.setProperty('--mx',(e.clientX-r.left)+'px');
    card.style.setProperty('--my',(e.clientY-r.top)+'px');
  });
});
