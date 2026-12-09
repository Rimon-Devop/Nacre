import * as THREE from '../vendor/three.module.min.js';

/* Ashima 3D simplex noise (MIT) */
const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const vertexShader = /* glsl */`
uniform float uTime;
uniform float uAmp;
uniform vec3  uPointer;   // direction in object space
uniform float uPush;      // 0..1 how strongly the pointer pulls
varying vec3 vNormal;
varying vec3 vView;
varying float vNoise;
${NOISE}

float field(vec3 p){
  float n = snoise(p * .9 + vec3(uTime * .16, uTime * .11, 0.)) * .6
          + snoise(p * 1.8 - vec3(0., uTime * .2, uTime * .09)) * .12;
  float pull = smoothstep(.55, 1., dot(normalize(p), uPointer)) * uPush * .45;
  return n * uAmp + pull;
}
vec3 displace(vec3 p){ return p + normalize(p) * field(p); }

void main(){
  vec3 p = position;
  vec3 n = normalize(normal);
  // tangent frame for normal reconstruction
  vec3 t = normalize(cross(n, abs(n.y) < .99 ? vec3(0.,1.,0.) : vec3(1.,0.,0.)));
  vec3 b = normalize(cross(n, t));
  float e = .012;
  vec3 d0 = displace(p);
  vec3 d1 = displace(p + t * e);
  vec3 d2 = displace(p + b * e);
  vec3 dn = normalize(cross(d1 - d0, d2 - d0));
  if (dot(dn, n) < 0.) dn = -dn;

  vNoise = field(p);
  vec4 world = modelMatrix * vec4(d0, 1.);
  vNormal = normalize(mat3(modelMatrix) * dn);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */`
uniform float uTime;
varying vec3 vNormal;
varying vec3 vView;
varying float vNoise;

vec3 thinFilm(float t){
  // cosine palette tuned to mother-of-pearl: pink, mint, lilac, gold
  return .55 + .45 * cos(6.28318 * (vec3(1.) * t + vec3(.0, .33, .67)));
}

void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vView);
  float ndv = clamp(dot(N, V), 0., 1.);
  float fres = pow(1. - ndv, 2.2);

  vec3 L1 = normalize(vec3(-.6, .8, .7));
  vec3 L2 = normalize(vec3(.8, -.3, .4));
  float dif = max(dot(N, L1), 0.) * .65 + max(dot(N, L2), 0.) * .2 + .35;

  vec3 base = vec3(.95, .93, .97);
  vec3 film = thinFilm(ndv * 1.4 + vNoise * 1.6 + uTime * .03);
  vec3 col = mix(base, film, .28 + fres * .45);
  col *= dif;

  // subsurface warmth in the shadowed side
  col += vec3(.95, .6, .7) * pow(1. - max(dot(N, L1), 0.), 3.) * .12;

  // specular
  vec3 H = normalize(L1 + V);
  col += pow(max(dot(N, H), 0.), 90.) * .9;
  col += pow(max(dot(N, normalize(L2 + V)), 0.), 40.) * .15;

  // environment rim picks up the ultramarine page
  col = mix(col, vec3(.35, .4, 1.), fres * .55);
  col += fres * vec3(.6, .7, 1.) * .25;

  gl_FragColor = vec4(col, 1.);
}`;

export function startScene(canvas, { reduced = false } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' })
          || canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) throw new Error('WebGL unavailable');

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
  camera.position.set(0, 0, 7);

  const small = Math.min(innerWidth, innerHeight) < 700;
  const detail = small ? 48 : 96;

  const uniforms = {
    uTime: { value: 0 },
    uAmp: { value: .28 },
    uPointer: { value: new THREE.Vector3(0, 0, 1) },
    uPush: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const pearl = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), mat);
  scene.add(pearl);

  // three small satellite pearls for depth
  const satMat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uAmp: { value: .05 }, uPush: { value: 0 } },
    vertexShader, fragmentShader,
  });
  const satGeo = new THREE.IcosahedronGeometry(1, 12);
  const sats = [
    { r: .13, orbit: 2.1, speed: .32, tilt: .5, phase: 0 },
    { r: .08, orbit: 1.75, speed: -.45, tilt: -.7, phase: 2 },
    { r: .05, orbit: 2.5, speed: .22, tilt: 1.1, phase: 4 },
  ].map(s => {
    const m = new THREE.Mesh(satGeo, satMat);
    m.scale.setScalar(s.r);
    scene.add(m);
    return { ...s, mesh: m };
  });

  // ---------- state ----------
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, active: 0, tActive: 0 };
  const layout = { x: 0, y: 0, s: 1, tx: 0, ty: 0, ts: 1 };
  let visible = true;
  let viewW = 1, viewH = 1;

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    viewW = viewH * camera.aspect;
  }
  resize();
  addEventListener('resize', resize);

  addEventListener('pointermove', e => {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = -(e.clientY / innerHeight) * 2 + 1;
    pointer.tActive = 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer.tActive = 0; });

  // ---------- scroll choreography ----------
  const hero = document.querySelector('.hero');
  const contact = document.querySelector('.contact');

  function computeLayout() {
    const vh = innerHeight;
    const portrait = viewW < viewH;
    const heroR = hero.getBoundingClientRect();
    const contR = contact.getBoundingClientRect();
    const heroGone = heroR.bottom <= 0;
    const contactSeen = contR.top < vh;
    visible = !heroGone || contactSeen;

    // base size in world units: the pearl fills ~40% of the short side
    const base = Math.min(viewW, viewH) * (portrait ? .36 : .27);

    if (contactSeen && contR.top < vh * .9) {
      // the pearl rises like a moon from the bottom of the contact section
      const t = THREE.MathUtils.clamp(1 - contR.top / vh, 0, 1);
      layout.tx = 0;
      layout.ty = -viewH * (portrait ? .5 : .56) - (1 - t) * viewH * .4;
      layout.ts = base * (portrait ? 1.5 : 1.55);
    } else {
      const p = THREE.MathUtils.clamp(-heroR.top / vh, 0, 1);
      if (portrait) {
        layout.tx = viewW * .14;
        layout.ty = viewH * .24 + p * viewH * .5;
        layout.ts = base * .72 * (1 - p * .25);
      } else {
        layout.tx = viewW * .2;
        layout.ty = p * viewH * .55;
        layout.ts = base * (1 - p * .25);
      }
    }
  }
  addEventListener('scroll', computeLayout, { passive: true });
  addEventListener('resize', computeLayout);
  computeLayout();
  layout.x = layout.tx; layout.y = layout.ty; layout.s = 0.001; // grow in on load

  // ---------- loop ----------
  let last = performance.now(), elapsed = 0;
  const dir = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  let raf = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, .05);
    last = now; elapsed += dt;
    const k = 1 - Math.pow(.001, dt);       // frame-rate independent easing
    const kSlow = 1 - Math.pow(.02, dt);

    layout.x += (layout.tx - layout.x) * kSlow;
    layout.y += (layout.ty - layout.y) * kSlow;
    layout.s += (layout.ts - layout.s) * kSlow;
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;
    pointer.active += (pointer.tActive - pointer.active) * kSlow;

    if (!visible) return;

    const t = reduced ? 0 : elapsed;
    uniforms.uTime.value = t;

    pearl.position.set(layout.x, layout.y, 0);
    pearl.scale.setScalar(layout.s);
    pearl.rotation.y = t * .12 + pointer.x * .35;
    pearl.rotation.x = Math.sin(t * .2) * .15 - pointer.y * .25;

    // pointer direction in the pearl's local space → bulge toward the cursor
    dir.set(pointer.x * viewW / 2 - layout.x, pointer.y * viewH / 2 - layout.y, layout.s * 1.6).normalize();
    pearl.updateMatrixWorld();
    inv.copy(pearl.matrixWorld).invert();
    dir.transformDirection(inv);
    uniforms.uPointer.value.copy(dir);
    const near = 1 - THREE.MathUtils.clamp(
      Math.hypot(pointer.x * viewW / 2 - layout.x, pointer.y * viewH / 2 - layout.y) / (layout.s * 2.6), 0, 1);
    uniforms.uPush.value = pointer.active * near;

    for (const s of sats) {
      const a = t * s.speed + s.phase;
      s.mesh.position.set(
        layout.x + Math.cos(a) * s.orbit * layout.s,
        layout.y + Math.sin(a) * Math.sin(s.tilt) * s.orbit * layout.s * .6,
        Math.sin(a) * Math.cos(s.tilt) * s.orbit * layout.s,
      );
      s.mesh.scale.setScalar(s.r * layout.s);
    }

    renderer.render(scene, camera);
  }
  frame();

  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = performance.now(); frame(); }
  });
}
