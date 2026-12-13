import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/* ------------------------------------------------------------------ *
 *  Gratitude Journal — three.js layer
 *  Her sahne DOM ile hizalıdır; WebGL yoksa / görsel yüklenemezse
 *  orijinal HTML+CSS tasarımı olduğu gibi çalışmaya devam eder.
 * ------------------------------------------------------------------ */

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const SRC = (document.currentScript && document.currentScript.src) || "";
const BASE = SRC.replace(/[^/]*$/, "");
const asset = (f) => BASE + "assets/" + f;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const ease = (t) => (t = clamp(t, 0, 1)) * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const FOV = 30;
const TAN = Math.tan((FOV * Math.PI) / 360);
const isMobile = () => matchMedia("(max-width: 760px)").matches;

/* ------------------------------ helpers ------------------------------ */

function loadTexture(url, aniso = 8) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = "anonymous"; // file:// üzerinde bilinçli olarak hata verir → DOM fallback
    im.onload = () => {
      const t = new THREE.Texture(im);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.needsUpdate = true;
      res(t);
    };
    im.onerror = () => rej(new Error("texture " + url));
    im.src = url;
  });
}

function avgColor(img) {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data;
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    return new THREE.Color(`rgb(${(r / n) | 0},${(gg / n) | 0},${(b / n) | 0})`);
  } catch (e) {
    return new THREE.Color("#1f5a44");
  }
}

function makeStage(host, opts = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: opts.antialias ?? true, alpha: true, powerPreference: "default" });
  } catch (e) {
    return null;
  }
  if (!renderer.getContext()) return null;
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 8000);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  if (opts.className) canvas.className = opts.className;
  host.appendChild(canvas);
  const st = { renderer, scene, camera, canvas, host, W: 1, H: 1, visible: false, t: 0, dpr: 1 };
  const dprMax = opts.dpr || 2;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, dprMax);
    if (w === st.W && h === st.H && dpr === st.dpr) return;
    st.W = w; st.H = h; st.dpr = dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = h / 2 / TAN;
    camera.updateProjectionMatrix();
    opts.onResize && opts.onResize(st);
  }

  let raf = 0, last = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    st.t += dt;
    resize();
    opts.onFrame && opts.onFrame(st, dt);
    st.frameFn && st.frameFn(dt);
    renderer.render(scene, camera);
  }
  const play = () => { if (!raf && st.visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver((es) => { st.visible = es[es.length - 1].isIntersecting; st.visible ? play() : stop(); }, { rootMargin: "120px" }).observe(opts.watch || host);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : play()));
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); stop(); });
  canvas.addEventListener("webglcontextrestored", play);
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  resize();
  st.env = () => {
    const pm = new THREE.PMREMGenerator(renderer);
    const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    return tex;
  };
  return st;
}

const pointer = { x: 0, y: 0, sx: 0, sy: 0, px: -9999, py: -9999 };
addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = (e.clientY / innerHeight) * 2 - 1;
  pointer.px = e.clientX;
  pointer.py = e.clientY;
}, { passive: true });

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/* ------------------------------ leaves ------------------------------- */

const LEAF_PAL = ["#287657", "#3f8f6a", "#6aa57a", "#a7b86a", "#c18538"].map((c) => new THREE.Color(c));

function leafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(0.34, -0.26, 0.3, 0.22, 0, 0.5);
  s.bezierCurveTo(-0.3, 0.22, -0.34, -0.26, 0, -0.5);
  return new THREE.ShapeGeometry(s, 10);
}

function makeLeaves(count, { sizeMin, sizeMax, zMin, zMax, opacity = 1, speed = 1 }) {
  const base = leafGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.attributes.position = base.attributes.position;
  const off = new Float32Array(count * 3), rnd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    off[i * 3] = Math.random() * 2 - 1;
    off[i * 3 + 1] = Math.random() * 2 - 1;
    off[i * 3 + 2] = lerp(zMin, zMax, Math.random());
    rnd[i * 4] = 0.6 + Math.random() * 0.7;
    rnd[i * 4 + 1] = Math.random();
    rnd[i * 4 + 2] = lerp(sizeMin, sizeMax, Math.random());
    rnd[i * 4 + 3] = Math.floor(Math.random() * 5);
  }
  geo.setAttribute("iOff", new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute("iRand", new THREE.InstancedBufferAttribute(rnd, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: opacity < 1,
    uniforms: {
      uTime: { value: 0 }, uScroll: { value: 0 }, uBox: { value: new THREE.Vector2(600, 400) },
      uPal: { value: LEAF_PAL.map((c) => new THREE.Vector3(c.r, c.g, c.b)) },
      uSpeed: { value: reduce ? 0 : speed }, uOpacity: { value: opacity }, uZ: { value: [zMin, zMax] },
    },
    vertexShader: /* glsl */ `
      uniform float uTime,uScroll,uSpeed; uniform vec2 uBox; uniform vec3 uPal[5]; uniform vec2 uZ;
      attribute vec3 iOff; attribute vec4 iRand;
      varying vec3 vCol; varying float vShade; varying vec2 vP;
      mat3 rotAxis(vec3 a,float g){float s=sin(g),c=cos(g),o=1.-c;
        return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,
                    o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,
                    o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
      void main(){
        float tt=uTime*uSpeed*iRand.x+iRand.y*40.;
        float H=uBox.y*2.;
        float sf=.2+.6*clamp((iOff.z-uZ.x)/max(uZ.y-uZ.x,1.),0.,1.);
        float y=mod(iOff.y*uBox.y+uBox.y-tt*34.+uScroll*sf,H)-uBox.y;
        float x=iOff.x*uBox.x+sin(tt*.9+iRand.y*6.2831)*46.+cos(tt*.37+iRand.y*3.)*22.;
        vec3 p=vec3(position.xy*iRand.z,0.);
        p.z+=position.x*position.x*iRand.z*2.2;
        vec3 ax=normalize(vec3(sin(iRand.y*17.),cos(iRand.y*11.),.55));
        mat3 R=rotAxis(ax,tt*1.05+iRand.y*6.28);
        vec3 n=R*vec3(0.,0.,1.);
        p=R*p;
        vShade=.58+.5*abs(dot(n,normalize(vec3(-.35,.65,.7))));
        vCol=uPal[int(iRand.w)];
        vP=position.xy;
        gl_Position=projectionMatrix*viewMatrix*vec4(vec3(x,y,iOff.z)+p,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; varying vec3 vCol; varying float vShade; varying vec2 vP;
      void main(){
        float rib=smoothstep(.018,.0,abs(vP.x+vP.y*.05))*step(-.38,vP.y);
        vec3 c=vCol*vShade; c=mix(c,vec3(.93,.97,.88)*vShade,rib*.28);
        gl_FragColor=vec4(c,uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/* ------------------------------ HERO --------------------------------- */

const IMG_ASPECT = 1838 / 856;

function paintingFallback() {
  const c = document.createElement("canvas");
  c.width = 1838; c.height = 856;
  const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 640);
  sky.addColorStop(0, "#fcecd0"); sky.addColorStop(1, "#fde9c4");
  g.fillStyle = sky; g.fillRect(0, 0, 1838, 856);
  g.fillStyle = "#f5b57d"; g.beginPath(); g.arc(1088, 427, 45, 0, 7); g.fill();
  const sea = g.createLinearGradient(0, 640, 0, 856);
  sea.addColorStop(0, "#9fcdc2"); sea.addColorStop(1, "#5fa9a4");
  g.fillStyle = sea; g.fillRect(0, 640, 1838, 216);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function drawScreen(cv, root) {
  const K = 8, GW = 97.7, GH = 211.83, B = 2.65;
  cv.width = Math.round(GW * K); cv.height = Math.round(GH * K);
  const g = cv.getContext("2d");
  g.scale(K, K);
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const txt = (el) => (el ? [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim() : "");
  const icon = (d, x, y, size, color) => {
    if (!d) return;
    g.save(); g.translate(x, y); g.scale(size / 24, size / 24);
    g.lineWidth = 1.65; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = color;
    g.stroke(new Path2D(d)); g.restore();
  };
  const iconOf = (el, i = 0) => { const p = $$(".icon path", el)[i]; return p && p.getAttribute("d"); };
  const sans = (w, s) => `${w} ${s}px Figtree, system-ui, sans-serif`;
  const serif = (w, s) => `${w} ${s}px Newsreader, Georgia, serif`;
  const mono = (s) => `${s}px ui-monospace, Menlo, monospace`;
  const ls = (v) => { if ("letterSpacing" in g) g.letterSpacing = v + "px"; };

  // bezel + screen
  rr(0, 0, GW, GH, 15.8); g.clip();
  g.fillStyle = "#151613"; g.fillRect(0, 0, GW, GH);
  rr(B, B, GW - 2 * B, GH - 2 * B, 15.8 - B);
  const bg = g.createLinearGradient(0, B, 0, GH);
  bg.addColorStop(0, "#f1efe5"); bg.addColorStop(0.12 * 0.9, "#f8f7f2"); bg.addColorStop(1, "#f8f7f2");
  g.fillStyle = bg; g.fill(); g.clip();

  const x0 = B + 4.5, cw = GW - 2 * x0, x1 = x0 + cw;
  let y = B;
  g.textBaseline = "middle";

  // status bar
  g.fillStyle = "#131510"; g.font = sans(600, 4.5);
  g.fillText(txt($(".status b", root)) || "3:18", x0 + 3, y + 6.6);
  rr(GW / 2 - 14, y + 2.55, 28, 7.9, 4); g.fillStyle = "#080908"; g.fill();
  g.save(); g.translate(x1 - 3 - 17, y + 6.5 - 1.84); g.scale(17 / 60, 17 / 60); g.fillStyle = "#131510"; g.strokeStyle = "#131510";
  g.fill(new Path2D("M1 12V9h3v3zm4 0V7h3v5zm4 0V4h3v8zm4 0V1h3v11zM20 4Q27-2 35 4l-1.6 2Q27 1 22 6zm3 3q5-4 9 0l-1.5 2q-3-2-6 0zm3 3q2-2 4 0l-2 2z"));
  g.lineWidth = 1.2; g.beginPath(); g.roundRect(39, 1, 18, 11, 3); g.stroke();
  g.beginPath(); g.roundRect(40.5, 2.5, 15, 8, 2); g.fill();
  g.fill(new Path2D("M58 4q3 2 0 5Z")); g.restore();
  y += 13;

  // write bar
  g.fillStyle = "#243d32"; g.font = serif(600, 7.9); ls(-0.32);
  g.fillText(txt($(".writebar", root)), x0, y + 8); ls(0);
  g.beginPath(); g.arc(x1 - 5, y + 8, 5, 0, 7); g.fillStyle = "#edece3"; g.fill();
  icon(iconOf($(".writebar", root)), x1 - 5 - 2.45, y + 8 - 2.45, 4.9, "#356a54");
  y += 16 + 4;

  // rhythm of the day
  g.fillStyle = "#505f54"; g.font = sans(600, 3.45); ls(0.15);
  g.fillText(txt($(".rhythm-row", root)), x0, y + 4.5); ls(0);
  {
    const t = txt($(".rhythm-row span", root)); g.font = sans(600, 3.25);
    const w = g.measureText(t).width + 5 + 2 + 5.2;
    rr(x1 - w, y + 0.5, w, 8, 4); g.fillStyle = "#eeece3"; g.fill();
    const cx = x1 - w + 2.6 + 2.5, cy = y + 4.5;
    g.lineWidth = 0.7; g.strokeStyle = "#dfdfd0"; g.beginPath(); g.arc(cx, cy, 2.15, 0, 7); g.stroke();
    g.strokeStyle = "#367859"; g.beginPath(); g.arc(cx, cy, 2.15, -Math.PI * 0.85, -Math.PI * 0.15); g.stroke();
    g.fillStyle = "#254737"; g.fillText(t, cx + 2.5 + 2, y + 4.6);
  }
  y += 9 + 2;

  // plot
  g.font = mono(3.35); g.fillStyle = "#5a655e";
  ["3", "2", "1", "0"].forEach((l, i) => {
    const ly = y + i * 8;
    g.fillStyle = "#5a655e"; g.fillText(l, x0, ly);
    g.strokeStyle = "#cbd4cb"; g.lineWidth = 0.28; g.setLineDash([0.9, 0.9]);
    g.beginPath(); g.moveTo(x0 + 6, ly); g.lineTo(x1, ly); g.stroke(); g.setLineDash([]);
  });
  {
    const tx = x0 + 4, th = 8, ty = y + 24 - th;
    const gr = g.createLinearGradient(0, ty, 0, ty + th); gr.addColorStop(0, "#46896940"); gr.addColorStop(1, "#46896905");
    g.fillStyle = gr; g.fillRect(tx, ty, x1 - tx, th);
    g.strokeStyle = "#387958"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(tx, ty); g.lineTo(x1, ty); g.stroke();
    g.fillStyle = "#367759"; g.beginPath(); g.arc((tx + x1) / 2, ty, 0.68, 0, 7); g.fill();
  }
  y += 24 + 2.3;

  // times
  g.font = mono(3.35); g.fillStyle = "#5a655e";
  g.fillText(txt($(".times span", root)), x0 + 4, y + 2.2);
  g.textAlign = "right"; g.fillText(txt($(".times", root)), x1, y + 2.2); g.textAlign = "left";
  y += 4.4 + 6;

  // composer
  {
    const h = 49;
    g.save(); g.shadowColor = "rgba(38,55,37,.11)"; g.shadowBlur = 1.6; g.shadowOffsetY = 0.4;
    rr(x0, y, cw, h, 6); g.fillStyle = "#fff"; g.fill(); g.restore();
    rr(x0, y, cw, h, 6); g.strokeStyle = "#e9e9e3"; g.lineWidth = 0.25; g.stroke();
    g.font = serif(400, 4.65); g.fillStyle = "#626c66"; g.textBaseline = "alphabetic";
    g.fillText(txt($(".composer", root)), x0 + 4.5, y + 6 + 4.2); g.textBaseline = "middle";
    const ry = y + h - 3 - 13.1;
    g.strokeStyle = "#eee"; g.lineWidth = 0.25; g.beginPath(); g.moveTo(x0 + 4.5, ry); g.lineTo(x1 - 4.5, ry); g.stroke();
    const my = ry + 2.4 + 5.35;
    icon(iconOf($(".composer", root), 0), x0 + 4.5 + 2, my - 2.6, 5.2, "#327256");
    icon(iconOf($(".composer", root), 1), x0 + 4.5 + 2 + 5.2 + 5, my - 2.6, 5.2, "#327256");
    const sv = txt($(".composer b", root)); g.font = sans(600, 4.1);
    const sw = g.measureText(sv).width + 10;
    rr(x1 - 4.5 - sw, my - 5.35, sw, 10.7, 5.4); g.fillStyle = "#408463"; g.fill();
    g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(sv, x1 - 4.5 - sw / 2, my + 0.1); g.textAlign = "left";
    y += h;
  }

  // notes row
  g.fillStyle = "#243d32"; g.font = serif(600, 5.4); ls(-0.16);
  g.fillText(txt($(".notes-row", root)), x0, y + 8.5); ls(0);
  {
    const t = txt($(".notes-row span", root)); g.font = sans(600, 3.25);
    const w = g.measureText(t).width + 4.06 + 2 + 5.2;
    rr(x1 - w, y + 4.3, w, 8.4, 4.2); g.fillStyle = "#eeece3"; g.fill();
    icon(iconOf($(".notes-row", root)), x1 - w + 2.6, y + 8.5 - 2.03, 4.06, "#254737");
    g.fillStyle = "#254737"; g.fillText(t, x1 - w + 2.6 + 4.06 + 2, y + 8.6);
  }
  y += 17;

  // entry
  {
    const body = txt($(".entry", root));
    g.font = serif(400, 4.28);
    const maxW = cw - 8, words = body.split(/\s+/), lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (g.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test;
    }
    if (cur) lines.push(cur);
    const h = 4 + 8 + lines.length * 6.4 + 4;
    g.save(); g.shadowColor = "rgba(38,55,37,.11)"; g.shadowBlur = 1.6; g.shadowOffsetY = 0.4;
    rr(x0, y, cw, h, 6); g.fillStyle = "#fff"; g.fill(); g.restore();
    rr(x0, y, cw, h, 6); g.strokeStyle = "#e9e9e3"; g.lineWidth = 0.25; g.stroke();
    g.fillStyle = "#eff0ec";
    lines.forEach((_, i) => g.fillRect(x0 + 4, y + 12 + i * 6.4 + 6.1, maxW, 0.3));
    g.font = mono(3.35); g.fillStyle = "#5a655e";
    g.fillText(txt($(".entry div", root)).split(/\s{2,}|•/)[0].trim(), x0 + 4, y + 4 + 3.4);
    g.textAlign = "right"; g.fillText("•••", x1 - 4, y + 4 + 3.4); g.textAlign = "left";
    icon(iconOf($(".entry", root)), x1 - 4 - 9 - 5.2, y + 4 + 3.4 - 2.6, 5.2, "#5a655e");
    g.font = serif(400, 4.28); g.fillStyle = "#243d32"; g.textBaseline = "alphabetic";
    lines.forEach((l, i) => g.fillText(l, x0 + 4, y + 12 + i * 6.4 + 4.7));
    g.textBaseline = "middle";
  }

  // tab bar
  {
    const tabsH = 22.6, ty = GH - B - tabsH, tx = B, tw = GW - 2 * B;
    g.fillStyle = "#fffef9"; g.fillRect(tx, ty, tw, tabsH + 1);
    g.fillStyle = "#e4e3d6"; g.fillRect(tx, ty, tw, 0.25);
    const items = $$(".tabs span", root), iw = (tw - 6) * 0.2;
    items.forEach((it, i) => {
      const cx = tx + 3 + iw / 2 + i * ((tw - 6 - iw) / 4);
      const col = i === 2 ? "#287657" : "#757b70";
      icon(iconOf(it), cx - 3, ty + 3.8, 6, col);
      g.fillStyle = col; g.font = sans(i === 2 ? 600 : 400, 3.2); g.textAlign = "center";
      g.fillText(txt(it) || it.textContent.trim(), cx, ty + 3.8 + 6 + 1.35 + 2);
    });
    g.textAlign = "left";
    rr(tx + tw * 0.32, GH - B - 2.3 - 1.15, tw * 0.36, 1.15, 1); g.fillStyle = "#1c211c"; g.fill();
  }
}

async function hero() {
  const heroEl = $(".hero"), land = $(".hero .land"), device = $(".device");
  if (!heroEl || !land || !device) return;
  const st = makeStage(land, { dpr: 1.75 });
  if (!st) return;
  heroEl.classList.add("gl-hero");
  const { scene, camera } = st;
  scene.environment = st.env();
  scene.environmentIntensity = 0.9;

  /* painted backdrop with 2.5D parallax + water shimmer */
  const paintMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uMap: { value: null }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uMouse: { value: new THREE.Vector2() },
      uTime: { value: 0 }, uIntro: { value: 0 }, uMobile: { value: 0 },
    },
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec4 uRect; uniform vec2 uMouse; uniform float uTime,uIntro,uMobile;
      varying vec2 vUv;
      float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec2 t=(vUv-uRect.xy)/(uRect.zw-uRect.xy);
        float zoom=1.+.034*uIntro; t=vec2((t.x-.62)/zoom+.62,t.y/zoom);
        vec2 tc=clamp(t,0.,1.);
        vec3 s0=pow(texture2D(uMap,tc).rgb,vec3(1./2.2));
        float horizon=.255;
        float sea=smoothstep(horizon+.012,horizon-.012,tc.y);
        float seaD=clamp(1.-tc.y/horizon,0.,1.);
        float green=smoothstep(.035,.13,s0.g-max(s0.b,s0.r*.9));
        float mtn=smoothstep(.0,.07,s0.b-s0.r*.8)*(1.-sea);
        float near=max(smoothstep(.34,.06,tc.y),smoothstep(.8,.92,tc.x)*smoothstep(.28,.5,tc.y));
        float d=sea*(.2+.35*seaD)+mtn*.16;
        d=max(d,green*(.42+.55*near));
        vec2 uv2=tc-uMouse*(d-.28)*vec2(.016,.010);
        float wmask=sea*(1.-green);
        uv2+=wmask*vec2(sin(tc.y*260.+uTime*1.25+tc.x*28.)*.0010,sin(tc.x*95.+uTime*.8)*.0005)*(.35+seaD);
        vec3 c=texture2D(uMap,clamp(uv2,0.,1.)).rgb;
        // sun glow + glitter
        float sd=length((tc-vec2(.592,.501))*vec2(2.15,1.));
        c+=vec3(1.,.74,.42)*exp(-sd*sd*5.)*(.035+.018*sin(uTime*.8));
        float col=exp(-pow((tc.x-.592)/.075,2.));
        float sp=pow(vn(vec2(tc.x*150.,tc.y*430.+uTime*1.6)),7.)*col*wmask*(.35+seaD);
        c+=vec3(1.,.84,.52)*sp*1.6;
        // cream fade at top (desktop)
        float ty=1.-vUv.y;
        float fa=ty<.46?mix(.937,.47,ty/.46):(ty<.78?mix(.47,0.,(ty-.46)/.32):0.);
        vec3 cream=pow(vec3(.988,.976,.945),vec3(2.2));
        c=mix(c,cream,fa*(1.-uMobile));
        float alpha=1.;
        if(uMobile>.5){alpha=smoothstep(1.,.74,t.y)*step(t.y,1.01);}
        gl_FragColor=vec4(c,alpha*smoothstep(0.,.35,uIntro));
        #include <colorspace_fragment>
      }`,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paintMat);
  bg.renderOrder = -10;
  scene.add(bg);
  loadTexture(asset("kiyi.webp"), 4).catch(paintingFallback).then((t) => { paintMat.uniforms.uMap.value = t; });

  const BGZ = -700;
  function layout() {
    const { W, H } = st, D = camera.position.z, k = (D - BGZ) / D;
    bg.position.z = BGZ;
    bg.scale.set(W * k, H * k, 1);
    const mob = isMobile();
    paintMat.uniforms.uMobile.value = mob ? 1 : 0;
    let dw, dh, left;
    if (mob) { dh = H * 0.63; dw = dh * IMG_ASPECT; left = (W - dw) * 0.95; }
    else {
      if (W / H > IMG_ASPECT) { dw = W; dh = W / IMG_ASPECT; } else { dh = H; dw = H * IMG_ASPECT; }
      left = (W - dw) * 0.62;
    }
    paintMat.uniforms.uRect.value.set(left / W, 0, (left + dw) / W, dh / H);
    leaves.material.uniforms.uBox.value.set(W / 2 + 60, H / 2 + 90);
    dust.material.uniforms.uD.value = D;
  }

  /* phone */
  const phone = new THREE.Group();
  const phoneRoot = new THREE.Group();
  phoneRoot.add(phone);
  scene.add(phoneRoot);
  const PH = 1 / 0.467, DEPTH = 0.07, BEV = 0.014;
  {
    const shape = roundedRectShape(1 - 0.024, PH - 0.024, 0.165);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEV, bevelSize: 0.012, bevelSegments: 5, curveSegments: 28 });
    geo.translate(0, 0, -DEPTH / 2);
    const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xd4cdbd, metalness: 1, roughness: 0.3, envMapIntensity: 1.25 }));
    phone.add(body);
    const btn = new THREE.MeshStandardMaterial({ color: 0x8d897f, metalness: 1, roughness: 0.4 });
    const addBtn = (x, y, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.014, h, 0.03), btn); m.position.set(x, y, 0); phone.add(m); };
    addBtn(-0.5 - 0.002, PH * 0.28, 0.07); addBtn(-0.5 - 0.002, PH * 0.17, 0.11); addBtn(-0.5 - 0.002, PH * 0.05, 0.11);
    addBtn(0.5 + 0.002, PH * 0.17, 0.17);
  }
  const screenMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, toneMapped: false });
  const GWr = 97.7 / 100, GHr = 211.83 / 100;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(GWr, GHr), screenMat);
  screen.position.z = DEPTH / 2 + BEV + 0.0015;
  screen.visible = false;
  phone.add(screen);
  // sheen over the glass
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(GWr, GHr), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uK: { value: 0 } },
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float uK;varying vec2 vUv;void main(){float b=exp(-pow((vUv.x*.8+vUv.y*.6-uK)*3.4,2.));gl_FragColor=vec4(1.,.98,.92,b*.16);}",
  }));
  glare.position.z = screen.position.z + 0.001;
  phone.add(glare);
  // warm glow
  {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,214,150,.55)"); gr.addColorStop(0.5, "rgba(255,214,150,.16)"); gr.addColorStop(1, "rgba(255,214,150,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2 * PH * 0.78), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.z = -0.6; phone.add(glow);
  }

  // screen content (localized text pulled from the DOM illustration)
  Promise.all(["600 20px Newsreader", "400 20px Newsreader", "italic 400 20px Newsreader", "400 20px Figtree", "600 20px Figtree"].map((f) => document.fonts.load(f).catch(() => 0)))
    .then(() => {
      const cv = document.createElement("canvas");
      drawScreen(cv, $(".glass", device));
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      screenMat.map = tex; screenMat.needsUpdate = true; screen.visible = true;
    }).catch((e) => console.warn("screen", e));

  /* particles */
  const leaves = makeLeaves(isMobile() ? 9 : 15, { sizeMin: 34, sizeMax: 96, zMin: -260, zMax: 260, speed: 1 });
  scene.add(leaves);
  const N = 140, pos = new Float32Array(N * 3), seed = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = Math.random() * 2 - 1; pos[i * 3 + 1] = Math.random() * 2 - 1; pos[i * 3 + 2] = lerp(-500, 300, Math.random());
    seed[i * 2] = Math.random(); seed[i * 2 + 1] = 2 + Math.random() * 6;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  dg.setAttribute("aSeed", new THREE.BufferAttribute(seed, 2));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: st.renderer.getPixelRatio() }, uD: { value: 1000 }, uBox: { value: new THREE.Vector2(600, 400) } },
    vertexShader: /* glsl */ `
      uniform float uTime,uPx,uD; uniform vec2 uBox; attribute vec2 aSeed; varying float vA;
      void main(){
        float t=uTime*(.25+aSeed.x*.4)+aSeed.x*50.;
        vec3 p=position; p.x=p.x*uBox.x+sin(t*.7+aSeed.x*9.)*30.;
        p.y=mod(position.y*uBox.y+uBox.y+t*22.,uBox.y*2.)-uBox.y;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_PointSize=aSeed.y*3.2*uPx*uD/-mv.z;
        vA=.35+.65*sin(uTime*1.3+aSeed.x*40.)*sin(uTime*.7+aSeed.x*13.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: "varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);a*=a;gl_FragColor=vec4(1.,.82,.5,a*max(vA,0.)*.75);}",
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  layout();
  new ResizeObserver(layout).observe(st.canvas);

  const hostRect = () => st.canvas.getBoundingClientRect();
  let intro = 0;
  const m = { x: 0, y: 0 };
  st.frameFn = (dt) => {
    intro = Math.min(1, intro + dt / (reduce ? 0.01 : 4.8));
    paintMat.uniforms.uIntro.value = reduce ? 1 : intro;
    paintMat.uniforms.uTime.value = reduce ? 0 : st.t;
    m.x = damp(m.x, pointer.x, 2.5, dt); m.y = damp(m.y, pointer.y, 2.5, dt);
    paintMat.uniforms.uMouse.value.set(reduce ? 0 : m.x, reduce ? 0 : -m.y);
    leaves.material.uniforms.uTime.value = st.t;
    dust.material.uniforms.uTime.value = reduce ? 0 : st.t;

    // phone follows its DOM placeholder
    const r = device.getBoundingClientRect(), h = hostRect();
    const W = r.width, cx = r.left + r.width / 2 - h.left - h.width / 2, cy = -(r.top + r.height / 2 - h.top - h.height / 2);
    const drift = Math.min(scrollY * 0.085, 62);
    const pin = easeOut((intro * 4.8) / 1.5);
    phoneRoot.position.set(cx, cy - drift - (1 - pin) * 40, 0);
    phoneRoot.scale.setScalar(W * (0.9 + 0.1 * pin));
    const turn = clamp(scrollY / 800, 0, 1);
    phone.rotation.set(
      0.05 + m.y * 0.1 + turn * 0.08,
      -0.2 + m.x * 0.3 - turn * 0.35 + (1 - pin) * -1.1,
      Math.sin(st.t * 0.6) * 0.012,
    );
    phone.position.y = reduce ? 0 : Math.sin(st.t * 0.9) * 0.018;
    glare.material.uniforms.uK.value = 0.2 + m.x * 0.5 + Math.sin(st.t * 0.4) * 0.15;
    screen.parent && (phoneRoot.visible = pin > 0.01);
    device.style.visibility = "hidden";
  };
  st.canvas.style.opacity = "1";
  return st;
}

/* ---------------------------- LIBRARY 3D ----------------------------- */

async function library() {
  const sec = $("#library"), shelf = sec && $(".shelf", sec);
  if (!shelf) return;
  const items = $$("figure", shelf).map((f) => ({ file: $("img", f).getAttribute("src").split("/").pop(), name: $("figcaption", f).textContent.trim() }));
  const n = items.length;
  const host = document.createElement("div");
  host.className = "stage stage-lib";
  host.tabIndex = 0;
  host.setAttribute("role", "group");
  host.setAttribute("aria-roledescription", "carousel");
  host.setAttribute("aria-label", ($("h2", sec) || {}).textContent || "Library");
  shelf.before(host);

  let books = [], shadows = [];
  const target = { v: Math.floor(n / 2) };
  let cur = target.v, center = -1, dragging = false, userTs = 0, hover = false;
  const tilt = { x: 0, y: 0 };
  const cap = document.createElement("div"), dots = document.createElement("div");
  cap.className = "lib-caption"; cap.setAttribute("aria-live", "polite");
  dots.className = "lib-dots";
  const wrapN = (x) => ((((x + n / 2) % n) + n) % n) - n / 2;

  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const root = new THREE.Group();

  const st = makeStage(host, {
    dpr: 2,
    onFrame(s, dt) {
      if (!books.length) return;
      if (!dragging) {
        if (!reduce && !hover && !host.matches(":focus-visible") && performance.now() - userTs > 7000 && s.t - (s._auto || 0) > 3.4) { s._auto = s.t; target.v += 1; }
        cur = damp(cur, target.v, reduce ? 40 : 5.5, dt);
      }
      const u = Math.min((s.H * 0.64) / 2.4, (s.W * 0.4) / 1.6);
      root.scale.setScalar(u);
      root.position.y = -s.H * 0.03;
      const ci = ((Math.round(cur) % n) + n) % n;
      if (ci !== center) { center = ci; cap.textContent = items[ci].name; $$("button", dots).forEach((b, i) => b.setAttribute("aria-current", i === ci ? "true" : "false")); }
      books.forEach((b, i) => {
        const o = wrapN(i - cur), ao = Math.abs(o), sg = Math.sign(o), a1 = Math.min(ao, 1);
        const x = sg * (ao < 1 ? ao * 2.05 : 2.05 + (ao - 1) * 1.12);
        b.position.set(x, Math.sin(s.t * 1.1 + i) * 0.04 * (1 - a1) * (reduce ? 0 : 1), 1.15 * (1 - a1) - ao * 0.32);
        b.rotation.set(tilt.y * (1 - a1) * 0.2, -sg * a1 * 0.82 + tilt.x * (1 - a1), 0);
        b.scale.setScalar(1 + 0.1 * (1 - a1));
        const sh = shadows[i];
        sh.position.set(x, -1.42, b.position.z - 0.1);
        sh.material.opacity = 0.55 * (1 - clamp((ao - 3) / 1.5, 0, 1));
        sh.scale.set(1.9 + (1 - a1) * 0.4, 0.55, 1);
        b.visible = sh.visible = ao < 4.6;
      });
    },
  });
  if (!st) { host.remove(); return; }
  st.scene.environment = st.env();
  st.scene.environmentIntensity = 0.55;
  st.scene.add(root);
  const key = new THREE.DirectionalLight(0xfff0da, 2.1); key.position.set(-4, 6, 9); st.scene.add(key);
  st.scene.add(new THREE.AmbientLight(0xffffff, 0.7));

  let textures;
  try {
    textures = await Promise.all(items.map((it) => loadTexture(asset(it.file), 8)));
  } catch (e) { host.remove(); st.renderer.dispose(); return; }
  sec.classList.add("gl-lib");
  sec.insertBefore(cap, shelf); sec.insertBefore(dots, shelf);

  const pageMat = new THREE.MeshStandardMaterial({ color: 0xefe7d2, roughness: 0.9 });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x1b4a3b, roughness: 0.7 });
  const sc = document.createElement("canvas"); sc.width = sc.height = 64;
  { const g = sc.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(20,50,40,.55)"); gr.addColorStop(1, "rgba(20,50,40,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const shTex = new THREE.CanvasTexture(sc);
  const geo = new THREE.BoxGeometry(1.6, 2.4, 0.22);
  items.forEach((it, i) => {
    const spine = new THREE.MeshStandardMaterial({ color: avgColor(textures[i].image).multiplyScalar(0.6), roughness: 0.6 });
    const cover = new THREE.MeshPhysicalMaterial({ map: textures[i], roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.6 });
    const b = new THREE.Mesh(geo, [pageMat, spine, pageMat, pageMat, cover, backMat]);
    b.userData.i = i;
    root.add(b); books.push(b);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    root.add(sh); shadows.push(sh);
    const dot = document.createElement("button");
    dot.type = "button"; dot.setAttribute("aria-label", it.name);
    dot.addEventListener("click", () => { userTs = performance.now(); target.v = Math.round(cur) + wrapN(i - Math.round(cur)); });
    dots.appendChild(dot);
  });

  /* interaction */
  let sx = 0, sv = 0, moved = 0, lastX = 0, lastT = 0, vel = 0;
  const canvas = st.canvas;
  host.addEventListener("pointerenter", () => (hover = true));
  host.addEventListener("pointerleave", () => { hover = false; tilt.x = 0; });
  host.addEventListener("pointermove", (e) => {
    const r = host.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    tilt.x = nx * 0.3; tilt.y = ny * 0.5;
    if (!dragging) return;
    const unit = r.width / 6.5;
    moved += Math.abs(e.clientX - lastX);
    const now = performance.now();
    vel = ((e.clientX - lastX) / Math.max(now - lastT, 1)) * 1000;
    lastX = e.clientX; lastT = now;
    cur = sv - (e.clientX - sx) / unit;
    target.v = cur;
  });
  host.addEventListener("pointerdown", (e) => {
    dragging = true; sx = lastX = e.clientX; sv = cur; moved = 0; vel = 0; lastT = performance.now(); userTs = performance.now();
    host.setPointerCapture(e.pointerId); host.classList.add("grab");
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false; host.classList.remove("grab"); userTs = performance.now();
    if (moved < 6) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, st.camera);
      const hit = raycaster.intersectObjects(books, false)[0];
      if (hit) { const i = hit.object.userData.i; target.v = Math.round(cur) + wrapN(i - Math.round(cur)); }
    } else {
      const unit = host.getBoundingClientRect().width / 6.5;
      target.v = Math.round(cur - clamp(vel / unit, -3, 3) * 0.35);
    }
  };
  host.addEventListener("pointerup", end);
  host.addEventListener("pointercancel", end);
  host.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { target.v = Math.round(target.v) + 1; userTs = performance.now(); e.preventDefault(); }
    if (e.key === "ArrowLeft") { target.v = Math.round(target.v) - 1; userTs = performance.now(); e.preventDefault(); }
  });
  host.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 4) { e.preventDefault(); target.v += Math.sign(e.deltaX) * 0.25; userTs = performance.now(); }
  }, { passive: false });
}

/* ---------------------------- THEME CARDS ---------------------------- */

async function themes() {
  const sec = $("#premium"), grid = sec && $(".themes", sec);
  if (!grid) return;
  const figs = $$("figure", grid);
  const st = makeStage(grid, { dpr: 2, className: "themes-canvas", watch: grid });
  if (!st) return;
  let textures;
  try {
    textures = await Promise.all(figs.map((f) => loadTexture(asset($("img", f).getAttribute("src").split("/").pop()), 8)));
  } catch (e) { st.renderer.dispose(); st.canvas.remove(); return; }
  grid.classList.add("gl-themes");

  const vs = "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
  const sdf = "float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}";
  const cards = figs.map((f, i) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uMap: { value: textures[i] }, uSize: { value: new THREE.Vector2(100, 200) }, uCrop: { value: new THREE.Vector2(1, 1) }, uRadius: { value: 13 }, uHover: { value: 0 }, uAlpha: { value: 0 }, uSheen: { value: 0 } },
      vertexShader: vs,
      fragmentShader: `uniform sampler2D uMap;uniform vec2 uSize,uCrop;uniform float uRadius,uHover,uAlpha,uSheen;varying vec2 vUv;${sdf}
        void main(){
          vec2 p=(vUv-.5)*uSize;float d=sdRB(p,uSize*.5,uRadius);
          float a=1.-smoothstep(-.8,.8,d);
          vec2 uv=vec2(.5+(vUv.x-.5)*uCrop.x,vUv.y*uCrop.y);
          vec3 c=texture2D(uMap,uv).rgb;
          float band=exp(-pow((vUv.x*.7+vUv.y*.5-uSheen)*5.,2.));
          c+=vec3(1.,.97,.9)*band*.2*(.35+uHover);
          c=mix(c,vec3(1.),smoothstep(-2.5,0.,d)*.22);
          gl_FragColor=vec4(c,a*uAlpha);
          #include <colorspace_fragment>
        }`,
    });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    const sm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uSize: { value: new THREE.Vector2(100, 200) }, uRadius: { value: 13 }, uAlpha: { value: 0 }, uHover: { value: 0 } },
      vertexShader: vs,
      fragmentShader: `uniform vec2 uSize;uniform float uRadius,uAlpha,uHover;varying vec2 vUv;${sdf}
        void main(){
          vec2 p=(vUv-.5)*uSize;float d=sdRB(p,uSize*.5-vec2(70.),uRadius);
          float a=(1.-smoothstep(-4.,34.,d))*(.2+.16*uHover)*uAlpha;
          gl_FragColor=vec4(.07,.2,.15,a);
        }`,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm);
    st.scene.add(shadow, card);
    return { card, shadow, mat, sm, hover: 0, rx: 0, ry: 0, i };
  });

  const frame = (dt) => {
    const gr = grid.getBoundingClientRect(), cr = st.canvas.getBoundingClientRect();
    const PADX = gr.left - cr.left, PADY = gr.top - cr.top;
    cards.forEach((c, i) => {
      const r = $("img", figs[i]).getBoundingClientRect();
      const w = r.width, h = r.height;
      const cx = r.left + w / 2 - gr.left + PADX - st.W / 2, cy = -(r.top + h / 2 - gr.top + PADY - st.H / 2);
      const inside = pointer.px >= r.left && pointer.px <= r.right && pointer.py >= r.top && pointer.py <= r.bottom;
      c.hover = damp(c.hover, inside ? 1 : 0, 7, dt);
      const nx = clamp(((pointer.px - r.left) / w) * 2 - 1, -1, 1), ny = clamp(((pointer.py - r.top) / h) * 2 - 1, -1, 1);
      c.ry = damp(c.ry, inside ? nx * 0.38 : 0, 8, dt);
      c.rx = damp(c.rx, inside ? ny * 0.26 : 0, 8, dt);
      const p = ease((st.t - 0.15 - i * 0.14) / 1.0);
      const float = reduce ? 0 : Math.sin(st.t * 0.9 + i * 1.3) * 5;
      c.card.position.set(cx, cy + float + (1 - p) * -60 + c.hover * 10, c.hover * 70);
      c.card.rotation.set(c.rx, c.ry, 0);
      c.card.scale.set(w, h, 1);
      c.shadow.position.set(cx, cy + float - 18 - c.hover * 6 + (1 - p) * -60, -10);
      c.shadow.scale.set(w + 140, h + 140, 1);
      const ta = 1080 / 2340, ba = w / h;
      c.mat.uniforms.uSize.value.set(w, h);
      c.mat.uniforms.uCrop.value.set(ba < ta ? ba / ta : 1, ba > ta ? ta / ba : 1);
      c.mat.uniforms.uAlpha.value = p; c.mat.uniforms.uHover.value = c.hover;
      c.mat.uniforms.uSheen.value = 0.1 + (st.t * 0.07 + i * 0.25) % 1.4 * 0.8 + c.ry * 0.6;
      c.sm.uniforms.uSize.value.set(w + 140, h + 140);
      c.sm.uniforms.uAlpha.value = p; c.sm.uniforms.uHover.value = c.hover;
    });
  };
  st.frameFn = frame;
}

/* ------------------------- YEAR MOSAIC (rhythm) ----------------------- */

function mosaic() {
  const sec = $(".rhythm");
  if (!sec) return;
  const COLS = 53, ROWS = 7, N = COLS * ROWS;
  const st = makeStage(sec, { dpr: 1.5, className: "mosaic-canvas", antialias: true });
  if (!st) return;
  sec.classList.add("gl-mosaic");
  st.scene.add(new THREE.AmbientLight(0xffffff, 1.0));
  const dl = new THREE.DirectionalLight(0xfff0d0, 2.4); dl.position.set(-3, 6, 4); st.scene.add(dl);
  const geo = new THREE.BoxGeometry(0.86, 1, 0.86); geo.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), N);
  mesh.frustumCulled = false;
  const group = new THREE.Group(); group.add(mesh); st.scene.add(group);

  let s = 7;
  const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const val = new Float32Array(N);
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const trend = 0.25 + 0.55 * (c / COLS), wk = r >= 5 ? 0.15 : 0;
    val[c * ROWS + r] = rnd() < 0.18 - 0.1 * (c / COLS) ? 0 : clamp(rnd() * 0.55 + trend * 0.7 + wk - 0.1, 0.04, 1);
  }
  const lo = new THREE.Color("#2a6e53"), mid = new THREE.Color("#4c9a73"), hi = new THREE.Color("#f3dcb2"), none = new THREE.Color("#1d5243"), tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const v = val[i];
    if (v < 0.06) tmp.copy(none); else if (v < 0.6) tmp.copy(lo).lerp(mid, v / 0.6); else tmp.copy(mid).lerp(hi, (v - 0.6) / 0.4);
    mesh.setColorAt(i, tmp);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  let started = -1;
  st.frameFn = (dt) => {
    if (started < 0) started = st.t;
    const cell = st.W * 1.15 / COLS, tt = reduce ? 4 : st.t;
    group.scale.setScalar(cell);
    const prog = clamp((sec.getBoundingClientRect().top * -1 + innerHeight) / (sec.offsetHeight + innerHeight), 0, 1);
    group.rotation.set(-1.0 + prog * 0.18 + pointer.y * 0.03, -0.18 + (prog - 0.5) * 0.25 + pointer.x * 0.05, 0.05);
    group.position.set(0, -st.H * 0.12, -200);
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const i = c * ROWS + r;
      const grow = easeOut((tt - started * 0 - c * 0.035) / 1.4);
      const wave = 0.5 + 0.5 * Math.sin(tt * 1.1 - c * 0.28 + r * 0.2);
      const hgt = (0.12 + val[i] * 2.8 * (0.82 + 0.18 * wave)) * grow;
      ps.set((c - COLS / 2) * 1, 0, (r - ROWS / 2) * 1);
      sc.set(1, Math.max(hgt, 0.02), 1);
      m4.compose(ps, q, sc); mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/* ------------------------------ AMBIENT ------------------------------- */

function ambient() {
  if (reduce || isMobile()) return;
  const leaves = makeLeaves(7, { sizeMin: 22, sizeMax: 48, zMin: -250, zMax: 150, opacity: 0.7, speed: 0.8 });
  const heroEl = $(".hero");
  const st = makeStage(document.body, { dpr: 1.5, className: "ambient", watch: document.body });
  if (!st) return;
  st.scene.add(leaves);
  st.visible = true;
  st.frameFn = () => {
    const hh = heroEl ? heroEl.offsetHeight : 700;
    st.canvas.style.opacity = String(clamp((scrollY - hh * 0.7) / (hh * 0.35), 0, 1));
    leaves.material.uniforms.uBox.value.set(st.W / 2 + 40, st.H / 2 + 70);
    leaves.material.uniforms.uTime.value = st.t;
    leaves.material.uniforms.uScroll.value = scrollY * 0.5;
  };
}

/* -------------------------------- init -------------------------------- */

function boot() {
  [hero, library, themes, mosaic, ambient].forEach((fn) => {
    try { const r = fn(); r && r.catch && r.catch((e) => console.warn("[3d]", fn.name, e)); } catch (e) { console.warn("[3d]", fn.name, e); }
  });
}
boot();
