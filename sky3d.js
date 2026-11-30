/* ============================================================
   SKY SCENE: a grassy hill under an open sky, with a retro computer on top.
   three.js comes from jsDelivr (see the importmap in index.html).

   Mounts on any element with data-sky (the homepage hero).
   A child [data-sky-slot] marks where the computer stands on the homepage.

   The rest of the page steers it with one event:
     dispatchEvent(new CustomEvent('sky:mode', {detail: {tod, tv, focus}}))
       tod    0 = day, .5 = golden hour, 1 = night
       tv     a channel name, or a list of names to cycle through
       focus  true glides the camera so the computer sits beside the page text

   Pauses off screen, renders one still frame for reduced motion, and
   leaves the CSS sky in place if WebGL is unavailable.
   ============================================================ */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 900px)').matches;

/* Light and colour at three times of day: [day, dusk, night] */
const PAL = {
  zen:   ['#2A61D4', '#24388C', '#070D2E'],
  mid:   ['#6B9DEE', '#5C6FC0', '#1A2A66'],
  hor:   ['#C4DBF8', '#F2B985', '#D98A4C'],
  far:   ['#5F7FA6', '#5A4E6E', '#121530'],
  key:   ['#FFF2DC', '#FFB27A', '#7C8CC6'],
  hemiS: ['#AECBF4', '#9193CB', '#1D2A64'],
  hemiG: ['#55702A', '#4C4124', '#0B100A'],
  rim:   ['#FFE0AE', '#FF9D58', '#B8643A']
};
const NUM = {key: [2.5, 1.6, .7], hemi: [1.2, .95, .6], rim: [.9, 1.5, .55], stars: [0, .2, 1], glow: [.35, .7, 1.5], env: [.75, .5, .18]};
const COL = {};
for (const k in PAL) COL[k] = PAL[k].map(h => new THREE.Color(h));
const tmpC = new THREE.Color();
function palC(k, t, out) {
  const a = COL[k];
  return t < .5 ? out.lerpColors(a[0], a[1], t * 2) : out.lerpColors(a[1], a[2], (t - .5) * 2);
}
function palN(k, t) {
  const a = NUM[k];
  return t < .5 ? a[0] + (a[1] - a[0]) * t * 2 : a[1] + (a[2] - a[1]) * (t - .5) * 2;
}

/* Hill: a squashed sphere whose crest sits at y = 0 under the computer */
const R = 8, SX = 1.8, SZ = 1.5;
const hillY = (x, z) => { const a = x / SX, b = z / SZ, q = R * R - a * a - b * b; return q > 0 ? Math.sqrt(q) - R : -R; };

const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/* ---- Small canvas textures ---- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return new THREE.CanvasTexture(c);
}
const softDot = () => canvasTex(128, 128, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
});
const seedTex = () => canvasTex(64, 64, x => {
  x.translate(32, 32); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.1;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, r = 22 + (i % 3) * 3;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); x.stroke();
    x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, 1.6, 0, 7); x.fillStyle = 'rgba(255,255,255,.7)'; x.fill();
  }
  x.beginPath(); x.arc(0, 0, 3.2, 0, 7); x.fillStyle = '#fff'; x.fill();
});
const shadowTex = () => canvasTex(128, 128, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.45, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
});
/* ---- The TV: Inflow's own channels, drawn live onto the CRT ---- */
const STRIPES = [[290, 467.3, 177.3, 0], [477.3, 654.7, 364.7, 187.3], [664.7, 842, 552, 374.7]];
const NOTCHES = [[448, -61], [635.5, -61], [192, 420]];
const CLIENTS = ['AnswerThis', 'antimattr', 'ByteAsk', 'Limrun', 'Blackbox AI', 'Verithrive'];
const CH_NUM = {mark: 1, views: 2, videos: 3, clients: 4, launch: 5, founders: 6, podcast: 7};
const CH_NAME = {mark: 'INFLOW', views: 'RESULTS', videos: 'THE WORK', clients: 'CLIENTS', launch: 'LAUNCH FILMS', founders: 'FOUNDER CONTENT', podcast: 'PODCASTS'};
const clamp01 = v => Math.max(0, Math.min(1, v));
const easeOut = v => 1 - Math.pow(1 - clamp01(v), 3);
const DISPLAY = '"Switzer", "Inter", system-ui, sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

function makeTV() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384;
  const x = c.getContext('2d'), W = 512, H = 384;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mk = document.createElement('canvas'); mk.width = W; mk.height = H;
  const mg = mk.getContext('2d');

  const bg = (a, b) => { const g = x.createRadialGradient(W / 2, H * .45, 10, W / 2, H / 2, W * .65); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, W, H); };
  const glowText = (txt, px, py, font, col, blur, align = 'center') => {
    x.save(); x.font = font; x.textAlign = align; x.textBaseline = 'middle'; x.fillStyle = col;
    x.shadowColor = col; x.shadowBlur = blur; x.fillText(txt, px, py); x.restore();
  };
  const spaced = (px) => { if ('letterSpacing' in x) x.letterSpacing = px + 'px'; };
  function mark(p, cx, cy, s, col) {
    mg.clearRect(0, 0, W, H); mg.save(); mg.translate(cx - 421 * s, cy - 180 * s); mg.scale(s, s);
    STRIPES.forEach(([a, b, c2, d], i) => {
      const e = easeOut((p - i * .12) / .4);
      mg.save(); mg.globalAlpha = e; mg.translate(-160 * (1 - e), 200 * (1 - e));
      mg.beginPath(); mg.moveTo(a, 0); mg.lineTo(b, 0); mg.lineTo(c2, 359); mg.lineTo(d, 359); mg.closePath();
      mg.fillStyle = col; mg.fill(); mg.restore();
    });
    mg.globalCompositeOperation = 'destination-out';
    NOTCHES.forEach(([nx, ny]) => { mg.beginPath(); mg.arc(nx, ny, 91, 0, 7); mg.fill(); });
    mg.globalCompositeOperation = 'source-over'; mg.restore();
    x.save(); x.shadowColor = col; x.shadowBlur = 22; x.drawImage(mk, 0, 0); x.restore();
  }
  function osd(name, t) {
    x.save(); spaced(3);
    glowText(`CH ${String(CH_NUM[name]).padStart(2, '0')}  ${CH_NAME[name]}`, 26, 28, `600 15px ${MONO}`, 'rgba(190,255,205,.9)', 8, 'left');
    x.restore();
  }

  const CH = {
    mark(t) {
      bg('#17265F', '#03050F');
      mark(t / 1.4, W / 2, H / 2 - 30, .3, '#FFE9C8');
      x.save(); x.globalAlpha = easeOut((t - .9) / .6); spaced(7);
      glowText('INFLOW MEDIA HOUSE', W / 2, H / 2 + 86, `600 19px ${MONO}`, 'rgba(255,233,200,.85)', 8);
      x.restore();
    },
    views(t) {
      bg('#2A1B4F', '#05040E');
      const k = easeOut(t / 1.8), n = Math.round(200 * k);
      glowText(`${n}M+`, W / 2, H / 2 - 30, `700 118px ${DISPLAY}`, '#FFD9A0', 26);
      x.save(); spaced(6); glowText('VIEWS GENERATED', W / 2, H / 2 + 48, `600 18px ${MONO}`, 'rgba(255,233,200,.8)', 6); x.restore();
      for (let i = 0; i < 14; i++) {   // a chart climbing along the bottom
        const hgt = (18 + Math.pow(i / 13, 1.8) * 70) * easeOut((t - i * .05) / .9);
        x.fillStyle = `rgba(255,190,120,${.35 + i / 30})`; x.fillRect(96 + i * 23, H - 30 - hgt, 15, hgt);
      }
    },
    videos(t) {
      bg('#0E2A4A', '#02060C');
      const cols = 12, rows = 6, tw = 30, th = 20, gx = (W - cols * (tw + 6)) / 2 + 3;
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const i = r * cols + q, on = clamp01((t * 40 - i) / 6);
        x.fillStyle = `rgba(${120 + (i * 37) % 120},${170 + (i * 53) % 80},255,${.08 + on * .42})`;
        x.fillRect(gx + q * (tw + 6), 70 + r * (th + 6), tw, th);
      }
      const n = Math.round(3000 * easeOut(t / 1.8));
      glowText(`${n.toLocaleString('en-US')}+`, W / 2, H / 2 + 34, `700 92px ${DISPLAY}`, '#CFE4FF', 24);
      x.save(); spaced(6); glowText('VIDEOS CREATED', W / 2, H - 50, `600 18px ${MONO}`, 'rgba(210,230,255,.85)', 6); x.restore();
    },
    clients(t) {
      bg('#1C2148', '#04050E');
      x.save(); spaced(6); glowText('TRUSTED BY', W / 2, 78, `600 16px ${MONO}`, 'rgba(255,233,200,.7)', 6); x.restore();
      x.save(); x.beginPath(); x.rect(0, 100, W, H - 130); x.clip();
      const step = 52, total = CLIENTS.length * step, off = (t * 34) % total;
      for (let k = 0; k < CLIENTS.length * 2; k++) {
        const y = 140 + k * step - off, d = Math.abs(y - (H / 2 + 30)) / 140;
        x.globalAlpha = clamp01(1 - d);
        glowText(CLIENTS[k % CLIENTS.length], W / 2, y, `700 40px ${DISPLAY}`, '#FFFFFF', 14);
      }
      x.restore();
      x.save(); spaced(4); glowText('BACKED BY Y COMBINATOR', W / 2, H - 24, `600 13px ${MONO}`, 'rgba(255,170,110,.85)', 6); x.restore();
    },
    launch(t) {
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0A0F2E'); g.addColorStop(.75, '#3A2A55'); g.addColorStop(1, '#F08A4A');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 46; i++) {   // stars streaking past
        const sx = (i * 97) % W, sy = ((i * 53 + t * (60 + (i % 5) * 30)) % (H + 40)) - 20;
        x.fillStyle = `rgba(255,255,255,${.25 + (i % 4) * .15})`; x.fillRect(sx, sy, 2, 2 + (i % 3) * 3);
      }
      const lift = Math.min(1, t / 3.5), ry = H * .7 - easeOut(lift) * 120 + Math.sin(t * 30) * 1.2, cx = W / 2, rw = 34;
      const fl = 1 + Math.sin(t * 40) * .12;
      const pl = x.createLinearGradient(0, ry + 70, 0, ry + 70 + 120 * fl);
      pl.addColorStop(0, 'rgba(255,250,220,1)'); pl.addColorStop(.3, 'rgba(255,170,80,.9)'); pl.addColorStop(1, 'rgba(255,90,40,0)');
      x.fillStyle = pl; x.beginPath(); x.moveTo(cx - 14, ry + 70); x.quadraticCurveTo(cx, ry + 70 + 150 * fl, cx + 14, ry + 70); x.fill();
      x.save(); x.shadowColor = 'rgba(255,170,90,.8)'; x.shadowBlur = 30;
      x.fillStyle = '#F3EEE6'; x.beginPath(); x.moveTo(cx - rw / 2, ry + 70); x.lineTo(cx - rw / 2, ry - 30);
      x.quadraticCurveTo(cx - rw / 2, ry - 80, cx, ry - 105); x.quadraticCurveTo(cx + rw / 2, ry - 80, cx + rw / 2, ry - 30); x.lineTo(cx + rw / 2, ry + 70); x.fill();
      x.restore();
      x.fillStyle = '#F08A3A'; x.beginPath(); x.moveTo(cx - rw / 2, ry + 30); x.lineTo(cx - rw, ry + 76); x.lineTo(cx - rw / 2, ry + 70); x.fill();
      x.beginPath(); x.moveTo(cx + rw / 2, ry + 30); x.lineTo(cx + rw, ry + 76); x.lineTo(cx + rw / 2, ry + 70); x.fill();
      x.fillStyle = '#1B2140'; x.beginPath(); x.arc(cx, ry - 30, 8, 0, 7); x.fill();
      const s = Math.floor(t), cs = Math.floor((t % 1) * 100);
      x.save(); spaced(4); glowText(`T+00:${String(s).padStart(2, '0')}:${String(cs).padStart(2, '0')}`, W - 26, H - 28, `600 16px ${MONO}`, 'rgba(255,220,180,.9)', 6, 'right'); x.restore();
    },
    founders(t) {
      bg('#20324F', '#050810');
      x.fillStyle = 'rgba(200,215,240,.22)';   // the founder, framed for camera
      x.beginPath(); x.arc(W / 2, H / 2 - 22, 46, 0, 7); x.fill();
      x.beginPath(); x.ellipse(W / 2, H / 2 + 112, 112, 78, 0, Math.PI, 0); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 3;
      const m = 44, L = 34;
      [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([px, py, sx, sy]) => {
        x.beginPath(); x.moveTo(px, py + sy * L); x.lineTo(px, py); x.lineTo(px + sx * L, py); x.stroke();
      });
      x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(W / 2 - 14, H / 2 - 22); x.lineTo(W / 2 + 14, H / 2 - 22); x.moveTo(W / 2, H / 2 - 36); x.lineTo(W / 2, H / 2 - 8); x.stroke();
      if (Math.sin(t * 4) > -.2) { x.save(); x.shadowColor = '#FF3B30'; x.shadowBlur = 14; x.fillStyle = '#FF3B30'; x.beginPath(); x.arc(W - 120, 70, 8, 0, 7); x.fill(); x.restore(); }
      x.save(); spaced(3); glowText('REC', W - 104, 71, `700 16px ${MONO}`, '#FFFFFF', 6, 'left'); x.restore();
      const f = Math.floor(t * 24);
      x.save(); spaced(3); glowText(`00:00:${String(Math.floor(t) % 60).padStart(2, '0')}:${String(f % 24).padStart(2, '0')}`, 64, H - 70, `600 15px ${MONO}`, 'rgba(255,255,255,.85)', 4, 'left'); x.restore();
      for (let i = 0; i < 10; i++) {   // audio meter
        const on = (Math.sin(t * 9 + i * .7) * .5 + .5) * 10 > i;
        x.fillStyle = on ? (i > 7 ? '#FF6B4A' : '#7DE3A0') : 'rgba(255,255,255,.12)'; x.fillRect(W - 84 + i * 6, H - 78, 4, 14);
      }
    },
    podcast(t) {
      bg('#2B1650', '#06030E');
      const on = .75 + .25 * Math.sin(t * 3);
      x.save(); x.shadowColor = `rgba(255,70,60,${on})`; x.shadowBlur = 24; x.fillStyle = `rgba(230,50,45,${.75 + .25 * on})`;
      x.beginPath(); x.roundRect(W / 2 - 74, 56, 148, 40, 20); x.fill(); x.restore();
      x.save(); spaced(5); glowText('ON AIR', W / 2, 77, `700 18px ${MONO}`, '#FFFFFF', 6); x.restore();
      const n = 44, bw = 6, gap = 3.6, sx = (W - n * (bw + gap)) / 2;
      for (let i = 0; i < n; i++) {   // the conversation as a waveform
        const v = Math.abs(Math.sin(t * 3.1 + i * .55) * Math.sin(t * 1.3 + i * .21)) * .85 + .1;
        const hgt = 8 + v * 120;
        const g = x.createLinearGradient(0, H / 2 + 30 - hgt / 2, 0, H / 2 + 30 + hgt / 2);
        g.addColorStop(0, '#D9B8FF'); g.addColorStop(1, '#8F5BFF');
        x.fillStyle = g; x.beginPath(); x.roundRect(sx + i * (bw + gap), H / 2 + 30 - hgt / 2, bw, hgt, 3); x.fill();
      }
      x.save(); spaced(5); glowText('30+ CLIPS / EPISODE', W / 2, H - 40, `600 15px ${MONO}`, 'rgba(230,210,255,.85)', 6); x.restore();
    }
  };

  let lastDraw = -1;
  function draw(name, t, now) {
    if (now - lastDraw < 1 / 30 && lastDraw >= 0) return;   // 30 fps is plenty for a CRT
    lastDraw = now;
    x.save(); (CH[name] || CH.mark)(t); x.restore();
    osd(name, t);
    tex.needsUpdate = true;
  }
  draw('mark', 99, 0);
  if (document.fonts) document.fonts.ready.then(() => { lastDraw = -1; });
  return {tex, draw};
}

function mount(host) {
  let renderer;
  const cv = document.createElement('canvas');
  cv.className = 'sky-gl'; cv.setAttribute('aria-hidden', 'true');
  try {
    renderer = new THREE.WebGLRenderer({canvas: cv, antialias: true, powerPreference: 'high-performance'});
  } catch (e) { return; }
  host.prepend(cv);

  const slot = host.querySelector('[data-sky-slot]');

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const BASE_FOV = 28;
  const cam = new THREE.PerspectiveCamera(BASE_FOV, 1, .1, 600);
  const TGT = new THREE.Vector3(0, .52, 0);

  /* ---- Lights ---- */
  const KEY_DIR = new THREE.Vector3(-.55, .62, .58).normalize();
  const SUN_SKY = new THREE.Vector3(-.6, .07, -1).normalize();
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.copy(KEY_DIR).multiplyScalar(10);
  const rim = new THREE.DirectionalLight(0xffffff, 1);
  rim.position.set(.5, 1.2, -3);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  const screenLight = new THREE.PointLight(0xffffff, 0, 3.2, 2);
  screenLight.position.set(0, .66, .95);
  scene.add(key, rim, hemi, screenLight);

  /* ---- Sky dome ---- */
  const skyU = {
    uZen: {value: new THREE.Color()}, uMid: {value: new THREE.Color()}, uHor: {value: new THREE.Color()},
    uFar: {value: new THREE.Color()}, uRim: {value: new THREE.Color()}, uSun: {value: SUN_SKY}, uT: {value: 0}
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: `varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform vec3 uZen,uMid,uHor,uFar,uRim,uSun;uniform float uT;varying vec3 vD;
      void main(){
        vec3 d=normalize(vD);float h=d.y;
        float bw=mix(.13,.055,uT);
        vec3 col=mix(uHor,uMid,smoothstep(-.03,bw,h));
        col=mix(col,uZen,smoothstep(bw*.6,.3,h));
        vec2 dz=normalize(d.xz+1e-4),sz=normalize(uSun.xz);
        float az=max(dot(dz,sz),0.);
        float band=exp(-abs(h)*30.)*(.3+.7*pow(az,4.));
        col+=uRim*band*(.18+.5*uT);
        float s=max(dot(d,uSun),0.);
        col+=uRim*(pow(s,600.)*3.+pow(s,24.)*.25)*(1.-uT*.6);
        col=mix(col,uFar,smoothstep(-.1,-.26,h));
        gl_FragColor=vec4(col,1.);
        ${OUT}
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), skyMat);
  scene.add(sky);

  /* ---- Stars ---- */
  const NST = small ? 700 : 1400;
  const stP = new Float32Array(NST * 3), stS = new Float32Array(NST), stPh = new Float32Array(NST);
  for (let i = 0; i < NST; i++) {
    const h = .08 + Math.pow(Math.random(), .7) * .92, a = Math.random() * Math.PI * 2, q = Math.sqrt(1 - h * h);
    stP.set([Math.cos(a) * q * 260, h * 260, Math.sin(a) * q * 260], i * 3);
    stS[i] = 1 + Math.pow(Math.random(), 8) * 3.2 + Math.random() * .8; stPh[i] = Math.random();
  }
  const stG = new THREE.BufferGeometry();
  stG.setAttribute('position', new THREE.BufferAttribute(stP, 3));
  stG.setAttribute('aS', new THREE.BufferAttribute(stS, 1));
  stG.setAttribute('aPh', new THREE.BufferAttribute(stPh, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {uTime: {value: 0}, uA: {value: 0}, uPR: {value: renderer.getPixelRatio()}},
    vertexShader: `attribute float aS,aPh;uniform float uTime,uPR,uA;varying float vA;
      void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        vA=uA*(.55+.45*sin(uTime*(.6+aPh*2.)+aPh*40.))*smoothstep(.05,.3,normalize(position).y);
        gl_PointSize=aS*uPR*1.6;}`,
    fragmentShader: `varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(vec3(1.,.97,.92)*a*a*vA,1.);}`
  });
  scene.add(new THREE.Points(stG, starMat));

  /* ---- Lighting uniforms shared by the hill and grass ---- */
  const litU = {
    uKey: {value: new THREE.Color()}, uKeyDir: {value: KEY_DIR}, uHemiS: {value: new THREE.Color()},
    uHemiG: {value: new THREE.Color()}, uRim: {value: new THREE.Color()},
    uScrCol: {value: new THREE.Color()}, uScrI: {value: 0}, uScrPos: {value: new THREE.Vector3(0, .66, .45)},
    uTime: {value: 0}
  };

  /* ---- Hill ---- */
  const hillGeo = new THREE.SphereGeometry(R, 220, 64, 0, Math.PI * 2, 0, .8);
  const hillMat = new THREE.ShaderMaterial({
    uniforms: litU,
    vertexShader: `varying vec3 vW,vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `
      uniform vec3 uKey,uKeyDir,uHemiS,uHemiG,uScrCol,uScrPos;uniform float uScrI;varying vec3 vW,vN;
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 N=normalize(vN);
        float n=n2(vW.xz*1.3)*.6+n2(vW.xz*5.)*.4;
        vec3 alb=mix(vec3(.022,.05,.01),vec3(.07,.12,.02),n);
        vec3 l=mix(uHemiG,uHemiS,N.y*.5+.5)*.8+uKey*max(dot(N,uKeyDir),0.)*.6;
        vec3 col=alb*l;
        float dd=distance(vW,uScrPos);col+=uScrCol*alb*uScrI*2./(1.+dd*dd*4.);
        gl_FragColor=vec4(col,1.);
        ${OUT}
      }`
  });
  const hill = new THREE.Mesh(hillGeo, hillMat);
  hill.scale.set(SX, 1, SZ); hill.position.y = -R;
  scene.add(hill);

  /* ---- Grass: one instanced draw, blades sway in a travelling gust ---- */
  const NG = small ? 24000 : 68000, SEG = 4;
  const bPos = [], bIdx = [];
  for (let i = 0; i < SEG; i++) bPos.push(-1, i / SEG, 0, 1, i / SEG, 0);
  bPos.push(0, 1, 0);
  for (let i = 0; i < SEG - 1; i++) { const a = i * 2; bIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  bIdx.push((SEG - 1) * 2, (SEG - 1) * 2 + 1, SEG * 2);
  const gGeo = new THREE.InstancedBufferGeometry();
  gGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  gGeo.setIndex(bIdx);
  const iPos = new Float32Array(NG * 3), iUp = new Float32Array(NG * 3), iP = new Float32Array(NG * 4), iT = new Float32Array(NG);
  const nv = new THREE.Vector3();
  for (let n = 0; n < NG;) {
    const u = Math.random() * 2 - 1, v = Math.random();
    const x = Math.sign(u) * Math.pow(Math.abs(u), 1.35) * 9;
    const z = -1.9 + Math.pow(v, 1.1) * 4.6;                   // stop well short of the camera
    if (Math.abs(x) < .38 && Math.abs(z) < .34) continue;   // under the computer
    const y = hillY(x, z);
    if (y < -3) continue;
    nv.set(x / (SX * SX), y + R, z / (SZ * SZ)).normalize();
    const near = Math.abs(x) < 1.2 && z > -.7 && z < 1.2;
    const fore = Math.max(0, z - 1.2) / 1.5;                  // shorter toward the camera so they don't loom
    iPos.set([x, y - .01, z], n * 3);
    iUp.set([nv.x, nv.y, nv.z], n * 3);
    iP.set([Math.random() * Math.PI, ((near ? .11 : .09) + Math.random() * .08) * (1 - fore * .45), .011 + Math.random() * .009, Math.random() * 6.28], n * 4);
    iT[n] = Math.random();
    n++;
  }
  gGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3));
  gGeo.setAttribute('iUp', new THREE.InstancedBufferAttribute(iUp, 3));
  gGeo.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 4));
  gGeo.setAttribute('iT', new THREE.InstancedBufferAttribute(iT, 1));
  gGeo.instanceCount = NG;
  const grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: litU,
    vertexShader: `
      attribute vec3 iPos,iUp;attribute vec4 iP;attribute float iT;
      uniform float uTime;varying float vT,vTint;varying vec3 vW;
      void main(){
        float t=position.y,rot=iP.x,h=iP.y,w=iP.z,ph=iP.w;
        vec3 up=normalize(iUp);
        vec3 side=normalize(cross(up,vec3(cos(rot),0.,sin(rot))));
        vec3 fwd=normalize(cross(side,up));
        float gust=sin(uTime*1.1-iPos.x*.7-iPos.z*.25)*.5+.5;
        float flut=sin(uTime*3.1+ph+iPos.x*2.3)*.18;
        float bend=(.16+gust*.42+flut)*t*t;
        vec3 wind=normalize(vec3(1.,0.,.3));
        vec3 p=iPos+side*w*position.x*(1.-t*.85)+up*h*t*(1.-bend*.25)+(wind*.85+fwd*.3)*bend*h;
        vT=t;vTint=iT;vW=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform vec3 uKey,uHemiS,uHemiG,uRim,uScrCol,uScrPos;uniform float uScrI;
      varying float vT,vTint;varying vec3 vW;
      void main(){
        vec3 base=mix(vec3(.012,.03,.006),vec3(.09,.17,.025),vT);
        vec3 tip=mix(vec3(.22,.3,.05),vec3(.46,.4,.1),vTint);
        vec3 alb=mix(base,tip,smoothstep(.4,1.,vT))*(.75+.5*vTint);
        vec3 l=mix(uHemiG,uHemiS,.3+.7*vT)*.85+uKey*(.3+.7*vT)*.5;
        vec3 col=alb*l+uRim*alb*pow(vT,3.)*1.7;
        float dd=distance(vW,uScrPos);col+=uScrCol*alb*uScrI*2.2*vT/(1.+dd*dd*4.);
        gl_FragColor=vec4(col,1.);
        ${OUT}
      }`
  });
  const grass = new THREE.Mesh(gGeo, grassMat);
  grass.frustumCulled = false;
  scene.add(grass);

  /* ---- The computer ---- */
  const mac = new THREE.Group();
  const beige = new THREE.MeshStandardMaterial({color: '#EADFC8', roughness: .58});
  const beige2 = new THREE.MeshStandardMaterial({color: '#D6C9AD', roughness: .64});
  const ink = new THREE.MeshStandardMaterial({color: '#151411', roughness: .45});
  const box = (w, h, d, r, mat, x, y, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat); m.position.set(x, y, z); mac.add(m); return m; };
  const BW = .86, BH = 1, BD = .8, BY = .07 + BH / 2, FZ = BD / 2, SY = BY + .14;
  box(.8, .08, .74, .03, beige2, 0, .04, 0);                        // foot
  box(BW, BH, BD, .07, beige, 0, BY, 0);                            // case
  box(.7, .56, .04, .035, beige2, 0, SY, FZ - .012);               // bezel
  box(.62, .48, .02, .045, ink, 0, SY, FZ + .002);                 // glass surround
  box(.25, .024, .02, .008, new THREE.MeshStandardMaterial({color: '#2B2823', roughness: .7}), .15, BY - .27, FZ);   // disk slot
  box(.05, .05, .014, .012, new THREE.MeshStandardMaterial({color: '#D08A3A', roughness: .35, metalness: .35}), -.3, BY - .27, FZ);  // badge
  for (let i = 0; i < 5; i++) box(.006, .3, .006, .002, beige2, BW / 2 - .001, BY + .2, -.24 + i * .06);  // side vents

  const SW = .56, SH = .42;
  const scrGeo = new THREE.PlaneGeometry(SW, SH, 24, 18);
  const sp = scrGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i) / (SW / 2), y = sp.getY(i) / (SH / 2); sp.setZ(i, .016 * (1 - x * x * .55 - y * y * .55)); }
  scrGeo.computeVertexNormals();
  const tv = makeTV();
  const scrU = {
    uTime: {value: 0}, uBars: {value: 0}, uStatic: {value: 1}, uLogo: {value: 1}, uOff: {value: 0}, uPower: {value: 1},
    uLogoTex: {value: tv.tex}
  };
  const screen = new THREE.Mesh(scrGeo, new THREE.ShaderMaterial({
    uniforms: scrU,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform float uTime,uBars,uStatic,uLogo,uOff,uPower;uniform sampler2D uLogoTex;varying vec2 vUv;
      float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 bars(vec2 uv){
        float i=floor(uv.x*7.);
        if(uv.y>.33){
          return i<1.?vec3(.75):i<2.?vec3(.75,.75,0):i<3.?vec3(0,.75,.75):i<4.?vec3(0,.75,0):i<5.?vec3(.75,0,.75):i<6.?vec3(.75,0,0):vec3(0,0,.75);
        }
        if(uv.y>.25) return i<1.?vec3(0,0,.75):i<2.?vec3(.04):i<3.?vec3(.75,0,.75):i<4.?vec3(.04):i<5.?vec3(0,.75,.75):i<6.?vec3(.04):vec3(.75);
        return uv.x<.18?vec3(0,.12,.3):uv.x<.36?vec3(1.):uv.x<.54?vec3(.2,0,.42):vec3(.04);
      }
      void main(){
        vec2 c=vUv-.5;
        float sy=1.-smoothstep(0.,.55,uOff)*.994, sx=1.-smoothstep(.55,1.,uOff)*.985;
        vec2 q=vec2(c.x/sx,c.y/sy)+.5;
        float inside=step(abs(c.x),.5*sx)*step(abs(c.y),.5*sy);
        vec3 col=bars(q)*uBars;
        float n=hs(floor(q*vec2(170.,130.))+fract(floor(uTime*24.)*.137)*vec2(91.7,47.3));
        col=mix(col,vec3(n*.85),uStatic);
        col=mix(col,texture2D(uLogoTex,q).rgb,uLogo);
        col+=vec3(1.)*smoothstep(.25,.6,uOff)*.9;
        col*=inside*uPower;
        col*=.84+.16*sin((vUv.y*230.+uTime*5.)*3.1416);
        col*=1.-.05*sin(vUv.y*3.+uTime*2.2);
        col*=.5+.5*smoothstep(.8,.28,length(c*vec2(1.,1.25)));
        col+=vec3(.012,.014,.02)+vec3(.05,.06,.08)*pow(max(0.,1.-length(c-vec2(-.2,.17))*2.6),2.);
        gl_FragColor=vec4(col*1.35,1.);
        ${OUT}
      }`
  }));
  screen.position.set(0, SY, FZ + .013);
  mac.add(screen);

  const glowTex = softDot();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0}));
  glow.position.set(0, SY, FZ + .25); glow.scale.set(1.5, 1.2, 1);
  mac.add(glow);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), new THREE.MeshBasicMaterial({map: shadowTex(), transparent: true, depthWrite: false, opacity: .8}));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .006;
  mac.add(shadow);
  mac.rotation.y = -.06;
  scene.add(mac);

  /* ---- Dandelion seeds drifting on the wind ---- */
  const NSD = small ? 36 : 80;
  const sdP = new Float32Array(NSD * 3), sdS = new Float32Array(NSD), seeds = [];
  const respawn = (s, any) => {
    s.x = any ? -8 + Math.random() * 16 : -8 - Math.random() * 2; s.y = .2 + Math.random() * 3.4; s.z = -2.5 + Math.random() * 6;
    s.v = .18 + Math.random() * .4; s.ph = Math.random() * 6.28; s.sz = .018 + Math.random() * .026;
  };
  for (let i = 0; i < NSD; i++) { const s = {}; respawn(s, true); seeds.push(s); sdS[i] = s.sz; }
  const sdG = new THREE.BufferGeometry();
  sdG.setAttribute('position', new THREE.BufferAttribute(sdP, 3));
  sdG.setAttribute('aS', new THREE.BufferAttribute(sdS, 1));
  const seedMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {uTex: {value: seedTex()}, uScale: {value: 1}, uCol: {value: new THREE.Color(1, 1, 1)}, uA: {value: .8}},
    vertexShader: `attribute float aS;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aS*uScale/-mv.z;}`,
    fragmentShader: `uniform sampler2D uTex;uniform vec3 uCol;uniform float uA;void main(){vec4 t=texture2D(uTex,gl_PointCoord);gl_FragColor=vec4(uCol*t.a*uA,1.);}`
  });
  const seedPts = new THREE.Points(sdG, seedMat);
  seedPts.frustumCulled = false;
  scene.add(seedPts);

  /* ---- Reflections: a soft copy of the sky ---- */
  function bakeEnv(t) {
    setTime(t);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(sky.geometry, skyMat));
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(envScene, .04).texture;
    pm.dispose();
  }

  /* ---- Time of day ---- */
  let tod = 0;
  function setTime(t) {
    tod = t;
    palC('zen', t, skyU.uZen.value); palC('mid', t, skyU.uMid.value); palC('hor', t, skyU.uHor.value);
    palC('far', t, skyU.uFar.value); palC('rim', t, skyU.uRim.value); skyU.uT.value = t;
    palC('key', t, litU.uKey.value).multiplyScalar(palN('key', t) * .45);
    palC('hemiS', t, litU.uHemiS.value).multiplyScalar(palN('hemi', t));
    palC('hemiG', t, litU.uHemiG.value).multiplyScalar(palN('hemi', t));
    palC('rim', t, litU.uRim.value).multiplyScalar(palN('rim', t) * .6);
    palC('key', t, key.color); key.intensity = palN('key', t);
    palC('rim', t, rim.color); rim.intensity = palN('rim', t);
    palC('hemiS', t, hemi.color); palC('hemiG', t, hemi.groundColor); hemi.intensity = palN('hemi', t);
    starMat.uniforms.uA.value = palN('stars', t);
    scene.environmentIntensity = palN('env', t);
    seedMat.uniforms.uA.value = .4 + t * .5;
    seedMat.uniforms.uCol.value.setRGB(1, 1 - t * .12, 1 - t * .3);
  }

  /* ---- Screen: channels, with a burst of static between them ---- */
  const HOME_TV = ['mark', 'views', 'videos', 'clients'];
  const HOLD = 5.2, FLIP = .45;
  let lineup = HOME_TV, ci = 0, chT = 0, flip = 0;
  const scrCol = new THREE.Color(), TV_COL = {
    mark: new THREE.Color(.75, .6, .45), views: new THREE.Color(.8, .55, .45), videos: new THREE.Color(.45, .6, .9), clients: new THREE.Color(.6, .6, .75),
    launch: new THREE.Color(.95, .6, .35), founders: new THREE.Color(.55, .7, .95), podcast: new THREE.Color(.7, .5, .95)
  };
  function tune(list) {
    const l = Array.isArray(list) ? list : [list];
    if (l.join() === lineup.join()) return;
    lineup = l; ci = 0; chT = 0; flip = FLIP;
  }
  function stepScreen(dt, time) {
    chT += dt;
    if (lineup.length > 1 && chT > HOLD) { ci = (ci + 1) % lineup.length; chT = 0; flip = FLIP; }
    if (flip > 0) flip = Math.max(0, flip - dt);
    const name = lineup[ci];
    tv.draw(name, chT, time);
    const st = flip > 0 ? 1 : 0;
    scrU.uStatic.value += (st - scrU.uStatic.value) * (1 - Math.exp(-dt * 22));
    scrU.uLogo.value = 1; scrU.uBars.value = 0; scrU.uOff.value = 0; scrU.uPower.value = 1; scrU.uTime.value = time;
    scrCol.copy(TV_COL[name] || TV_COL.mark).lerp(tmpC.setRGB(.5, .52, .56), scrU.uStatic.value);
    const g = palN('glow', tod);
    glow.material.color.copy(scrCol);
    glow.material.opacity = Math.min(1, .24 * g * (1 + Math.sin(time * 13) * .03));
    screenLight.color.copy(scrCol); screenLight.intensity = 2.4 * g;
    litU.uScrCol.value.copy(scrCol); litU.uScrI.value = g;
  }

  /* ---- Layout: where the computer stands, at home and when a page is open ---- */
  let W = 0, H = 0, dist = 7;
  const tanH = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2));
  const home = {x: 0, y: 0, s: 0}, focusP = {x: 0, y: 0, s: 0}, cur = {x: 0, y: 0, s: 0};
  let focus = false, placed = false;
  function layout() {
    W = host.clientWidth; H = host.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    Object.assign(home, {x: W / 2, y: H * .62, s: H * .28});
    if (slot) {
      const hr = host.getBoundingClientRect(), r = slot.getBoundingClientRect();
      Object.assign(home, {x: r.left + r.width / 2 - hr.left, y: r.top + r.height * .5 - hr.top, s: Math.min(r.height, r.width * 1.2) * .66});
    }
    if (W > 900) Object.assign(focusP, {x: W * .74, y: H * .56, s: Math.min(H * .46, W * .3)});
    else Object.assign(focusP, {x: W * .5, y: H * .25, s: H * .2});
    if (!placed) { Object.assign(cur, focus ? focusP : home); placed = true; }
    seedMat.uniforms.uScale.value = H / (2 * tanH) * renderer.getPixelRatio();
    place();
  }
  function place() {
    const dx = cur.x - W / 2, dy = cur.y - H / 2, fw = W + 2 * Math.abs(dx), fh = H + 2 * Math.abs(dy);
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanH * fh / H));
    cam.aspect = fw / fh;
    cam.setViewOffset(fw, fh, dx < 0 ? -2 * dx : 0, dy < 0 ? -2 * dy : 0, W, H);
    dist = Math.max(3.6, H / (2 * tanH * cur.s) * 1.07);
  }

  /* ---- Loop ---- */
  let visible = true, last = performance.now(), time = 0, mx = 0, my = 0, cx = 0, cy = 0;
  if (!small && !reduce) addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, {passive: true});
  const DAY_T = .16;
  let todTarget = DAY_T, turn = 0;
  addEventListener('sky:mode', e => {
    const d = e.detail || {};
    if (d.tod != null) todTarget = d.tod;
    if (d.tv) tune(d.tv);
    if (d.focus != null) focus = !!d.focus;
    if (reduce) { setTime(todTarget); Object.assign(cur, focus ? focusP : home); place(); frame(0); }
  });
  function frame(dt) {
    time += dt;
    if (Math.abs(todTarget - tod) > .002) setTime(tod + (todTarget - tod) * (1 - Math.exp(-dt * 1.8)));
    const tgt = focus ? focusP : home, k = 1 - Math.exp(-dt * 2.6);
    if (Math.abs(cur.x - tgt.x) + Math.abs(cur.y - tgt.y) + Math.abs(cur.s - tgt.s) > .5) {
      cur.x += (tgt.x - cur.x) * k; cur.y += (tgt.y - cur.y) * k; cur.s += (tgt.s - cur.s) * k; place();
    }
    turn += ((focus ? -.32 : -.06) - turn) * k;   // the computer turns toward the page text
    mac.rotation.y = turn;
    cx += (mx * .35 - cx) * .04; cy += (-my * .12 - cy) * .04;
    cam.position.set(cx + Math.sin(time * .08) * .08, .44 + cy + Math.sin(time * .11) * .02, dist);
    cam.lookAt(TGT.x + cx * .2, TGT.y, TGT.z);
    litU.uTime.value = time; starMat.uniforms.uTime.value = time;
    stepScreen(dt, time);
    for (let i = 0; i < NSD; i++) {
      const s = seeds[i];
      s.x += s.v * dt; s.y += (Math.sin(time * .9 + s.ph) * .05 + .02) * dt; s.z += Math.cos(time * .5 + s.ph) * .03 * dt;
      if (s.x > 8 || s.y > 4) respawn(s, false);
      sdP[i * 3] = s.x; sdP[i * 3 + 1] = s.y + Math.sin(time * 1.7 + s.ph) * .03; sdP[i * 3 + 2] = s.z;
    }
    sdG.attributes.position.needsUpdate = true;
    renderer.render(scene, cam);
  }
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 1 / 20); last = now;
    if (visible) frame(dt);
    requestAnimationFrame(loop);
  }

  bakeEnv(DAY_T);
  setTime(DAY_T);
  if (window.__skyMode) { const d = window.__skyMode; if (d.tod != null) { todTarget = d.tod; setTime(d.tod); } if (d.tv) tune(d.tv); focus = !!d.focus; }
  layout();
  if (reduce) {
    for (let i = 0; i < 40; i++) frame(1 / 20);
  } else {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);
    requestAnimationFrame(now => { last = now; loop(now); });
  }
  host.classList.add('sky-on');

  const ro = new ResizeObserver(() => { layout(); if (reduce) frame(0); });
  ro.observe(host);
  if (slot) ro.observe(slot);
}

/* Mount each scene as it nears the viewport, so footers cost nothing until scrolled to */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { io.unobserve(e.target); mount(e.target); }
}), {rootMargin: '600px 0px'});
document.querySelectorAll('[data-sky]').forEach(el => io.observe(el));
