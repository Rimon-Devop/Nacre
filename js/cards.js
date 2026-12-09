import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { NOISE } from './scene.js';

/* ================================================================
   Shared helpers
   ================================================================ */

/* A colourful studio: glowing panels in the brand palette, baked into a
   reflection map so every surface picks up the same coloured light. */
function studioEnv(renderer, base, panels) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(base);
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20),
    new THREE.MeshBasicMaterial({ color: base, side: THREE.BackSide }));
  env.add(room);
  for (const p of panels) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.i), side: THREE.DoubleSide }));
    m.position.set(...p.pos);
    m.lookAt(0, 0, 0);
    env.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, .03).texture;
  pmrem.dispose();
  return tex;
}

function gradientBg(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(256, 230, 10, 256, 256, 380);
  grd.addColorStop(0, inner); grd.addColorStop(1, outer);
  g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadowFloor(y, opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
  return m;
}

function sun(color, intensity, pos, size = 4) {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.set(...pos);
  l.castShadow = true;
  l.shadow.mapSize.set(1024, 1024);
  Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: .5, far: 30 });
  l.shadow.bias = -.0004;
  l.shadow.normalBias = .02;
  return l;
}

/* Living surface: displace a physical material along its normals with a GLSL
   field, and rebuild the normals so lighting follows the new shape. */
function livingSurface(material, fieldGLSL, uniforms) {
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `uniform float uTime;\nuniform float uAmp;\n${NOISE}\nfloat field(vec3 p){ ${fieldGLSL} }\n` +
      sh.vertexShader
        .replace('#include <beginnormal_vertex>', `
          vec3 n0 = normalize(normal);
          vec3 tA = normalize(cross(n0, abs(n0.y) < .99 ? vec3(0.,1.,0.) : vec3(1.,0.,0.)));
          vec3 tB = normalize(cross(n0, tA));
          vec3 d0 = position + n0 * field(position);
          vec3 pA = position + tA * .01; vec3 pB = position + tB * .01;
          vec3 d1 = pA + n0 * field(pA);
          vec3 d2 = pB + n0 * field(pB);
          vec3 objectNormal = normalize(cross(d1 - d0, d2 - d0));
          if (dot(objectNormal, n0) < 0.) objectNormal = -objectNormal;
          vec3 livingPos = d0;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = livingPos;');
  };
  material.customProgramCacheKey = () => fieldGLSL;
  return material;
}

const ease = (a, b, k) => a + (b - a) * k;

/* ================================================================
   Tidewater Audio: an iridescent ear-cushion ring rippling with sound
   ================================================================ */
function audio(scene, camera, renderer) {
  scene.background = gradientBg('#2a2550', '#09091a');
  scene.environment = studioEnv(renderer, '#05050c', [
    { color: '#3a40ff', i: 12, w: 9, h: 7, pos: [-7, 2, 3] },
    { color: '#FF7A2F', i: 9, w: 6, h: 5, pos: [7, -1, 2] },
    { color: '#F2C9D3', i: 10, w: 10, h: 3, pos: [0, 8, 1] },
    { color: '#ffffff', i: 16, w: 3, h: 3, pos: [2, 3, 8] },
  ]);
  camera.userData.base = new THREE.Vector3(0, .5, 8.2);
  camera.userData.target = new THREE.Vector3(0, 0, 0);

  const u = { uTime: { value: 0 }, uAmp: { value: .5 } };
  const finishes = ['#ff7a2f', '#d8dbe3', '#26262e', '#7f93ff'].map(c => new THREE.Color(c));
  const mat = livingSurface(new THREE.MeshPhysicalMaterial({
    color: finishes[0], metalness: 1, roughness: .16,
    iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [220, 820],
    clearcoat: .6, clearcoatRoughness: .1,
  }), `
    float a = atan(p.y, p.x);
    return uAmp * (sin(a * 7. - uTime * 2.6) * .03 + sin(a * 3. + uTime * 1.3) * .02)
         + snoise(p * 1.1 + uTime * .2) * .015;`, u);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, .44, 128, 256), mat);
  ring.castShadow = true;
  scene.add(ring);

  // two glossy "drivers" orbit through the ring: they pass in front of and behind it
  const drvMat = new THREE.MeshPhysicalMaterial({ color: '#EEEDF4', metalness: .9, roughness: .12, iridescence: .6, iridescenceThicknessRange: [300, 700] });
  const drivers = [0, Math.PI].map(ph => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(.2, 48, 32), drvMat);
    d.userData.ph = ph; scene.add(d); return d;
  });

  scene.add(new THREE.AmbientLight('#4b4fd6', .25));

  let idx = 0, timer = 0;
  return {
    update(t, dt, hover) {
      u.uTime.value = t;
      u.uAmp.value = .4 + hover * .7;
      ring.rotation.set(1.05 + Math.sin(t * .4) * .15, t * .35, .25);
      drivers.forEach(d => {
        const a = t * .9 + d.userData.ph;
        d.position.set(Math.cos(a) * 2.25, Math.sin(a * 2) * .35, Math.sin(a) * 2.25);
      });
      timer += dt;
      if (timer > (hover > .9 ? 1.2 : 2.6)) { timer = 0; idx = (idx + 1) % finishes.length; }
      mat.color.lerp(finishes[idx], .05);
    },
  };
}

/* ================================================================
   Halden Clinic: porcelain forms seen through a drifting glass lens
   ================================================================ */
function clinic(scene, camera, renderer) {
  scene.background = gradientBg('#f6fbfa', '#c7dedb');
  scene.environment = studioEnv(renderer, '#cfe1df', [
    { color: '#ffffff', i: 3, w: 10, h: 6, pos: [-6, 5, 5] },
    { color: '#F2C9D3', i: 3, w: 6, h: 6, pos: [7, 1, 2] },
    { color: '#1A1FB8', i: 2.5, w: 6, h: 3, pos: [0, -4, 6] },
  ]);
  camera.userData.base = new THREE.Vector3(0, 1.2, 8.6);
  camera.userData.target = new THREE.Vector3(0, .1, 0);

  const porcelain = new THREE.MeshPhysicalMaterial({ color: '#f7f7f4', roughness: .14, clearcoat: 1, clearcoatRoughness: .05, iridescence: .35, iridescenceThicknessRange: [200, 500], sheen: .6, sheenColor: '#bfe3df' });
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(.78, .26, 260, 40, 2, 3), porcelain);
  knot.position.set(-.35, .15, -1.1); knot.castShadow = true;

  const pebble = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48),
    new THREE.MeshPhysicalMaterial({ color: '#f2b9c8', roughness: .25, clearcoat: 1, iridescence: .4 }));
  pebble.scale.set(.55, .38, .5); pebble.position.set(1.35, -1.02, -.4); pebble.castShadow = true;

  const bead = new THREE.Mesh(new THREE.SphereGeometry(.22, 48, 32),
    new THREE.MeshPhysicalMaterial({ color: '#1A1FB8', metalness: .3, roughness: .15, clearcoat: 1 }));
  bead.position.set(-1.6, -1.18, .3); bead.castShadow = true;

  const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff', transmission: 1, thickness: 1.2, roughness: 0, ior: 1.5,
      dispersion: 4, iridescence: .5, iridescenceThicknessRange: [300, 900],
    }));
  lens.position.set(.6, -.4, 1.1); lens.castShadow = true;

  scene.add(knot, pebble, bead, lens, shadowFloor(-1.4, .16), sun('#ffffff', 1.8, [-3, 7, 4]));

  return {
    update(t, dt, hover) {
      knot.rotation.set(t * .25, t * .32, 0);
      lens.position.x = ease(lens.position.x, .9 - hover * 1.7, .06);
      lens.position.y = -.4 + Math.sin(t * .9) * .08;
      lens.rotation.y = t * .2;
    },
  };
}

/* ================================================================
   Moss & Meridian: a twisting glass tower casting real shadows
   ================================================================ */
function tower(scene, camera, renderer) {
  scene.background = gradientBg('#e3e7da', '#aab398');
  scene.environment = studioEnv(renderer, '#b8bfa8', [
    { color: '#fff1dc', i: 6, w: 8, h: 6, pos: [6, 5, 3] },
    { color: '#F2C9D3', i: 2.5, w: 6, h: 6, pos: [-7, 2, 2] },
    { color: '#1A1FB8', i: 2, w: 6, h: 3, pos: [0, 6, -6] },
  ]);
  camera.userData.base = new THREE.Vector3(0, 3.4, 13.5);
  camera.userData.target = new THREE.Vector3(0, 2.15, 0);

  const glass = new THREE.MeshPhysicalMaterial({
    color: '#f2f7ef', transmission: .92, thickness: 1, roughness: .12, ior: 1.45,
    iridescence: .55, iridescenceThicknessRange: [250, 700],
    attenuationColor: '#8eaa86', attenuationDistance: 1.6,
  });
  const stone = new THREE.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: .55, clearcoat: .3 });
  const accent = new THREE.MeshPhysicalMaterial({ color: '#FF7A2F', roughness: .25, clearcoat: 1, iridescence: .3 });
  const slab = new RoundedBoxGeometry(1.9, .17, 1.25, 4, .05);
  const plate = new RoundedBoxGeometry(2.05, .045, 1.4, 2, .02);

  const g = new THREE.Group(); scene.add(g);
  const floors = [];
  const N = 12;
  for (let i = 0; i < N; i++) {
    const f = new THREE.Group();
    const body = new THREE.Mesh(slab, i === N - 1 ? accent : glass);
    const p = new THREE.Mesh(plate, stone); p.position.y = -.11;
    body.castShadow = p.castShadow = true;
    f.add(body, p);
    g.add(f); floors.push(f);
  }
  scene.add(shadowFloor(0, .3), sun('#fff3e0', 2.6, [5, 6, 3], 5));

  let spread = 0;
  return {
    update(t, dt, hover) {
      spread = ease(spread, hover, .06);
      const gap = .27 + spread * .12;
      floors.forEach((f, i) => {
        f.position.y = .14 + i * gap;
        f.rotation.y = i * (.085 + spread * .06);
      });
      g.rotation.y = t * .18;
    },
  };
}

/* ================================================================
   Sleepline: a breathing night orb pulsing like sound, in a field of stars
   ================================================================ */
function night(scene, camera, renderer) {
  scene.background = gradientBg('#2d2163', '#06051a');
  scene.environment = studioEnv(renderer, '#05040f', [
    { color: '#8a6bff', i: 7, w: 8, h: 6, pos: [-7, 3, 3] },
    { color: '#ffcf8a', i: 7, w: 5, h: 4, pos: [7, 2, 4] },
    { color: '#F2C9D3', i: 4, w: 7, h: 2, pos: [0, -7, 2] },
    { color: '#1A1FB8', i: 8, w: 6, h: 6, pos: [0, 2, -8] },
  ]);
  camera.userData.base = new THREE.Vector3(0, 0, 8);
  camera.userData.target = new THREE.Vector3(0, 0, 0);

  const u = { uTime: { value: 0 }, uAmp: { value: .5 } };
  const orbMat = livingSurface(new THREE.MeshPhysicalMaterial({
    color: '#d9ceff', metalness: .55, roughness: .16,
    iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessRange: [300, 1100],
    clearcoat: 1, clearcoatRoughness: .08,
  }), `
    float beat = pow(.5 + .5 * sin(uTime * 3.4), 6.);
    return uAmp * (snoise(p * .85 + vec3(0., uTime * .3, 0.)) * .2
                 + snoise(p * 1.7 - uTime * .35) * .035) + beat * uAmp * .045;`, u);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 80), orbMat);
  scene.add(orb);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.15, .018, 16, 240),
    new THREE.MeshPhysicalMaterial({ color: '#ffd49a', metalness: 1, roughness: .15 }));
  ring.rotation.set(1.2, .25, .2);
  scene.add(ring);

  // stars at real depth, so they shift as the camera moves
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 4 + Math.random() * 9, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), -Math.abs(r * Math.cos(ph)) - 1], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#EEEDF4', size: .035, transparent: true, opacity: .8, depthWrite: false }));
  scene.add(stars);

  return {
    update(t, dt, hover) {
      u.uTime.value = t;
      u.uAmp.value = .5 + hover * .6;
      orb.rotation.y = t * .12;
      ring.rotation.z = .2 + t * .12;
      stars.rotation.z = t * .01;
    },
  };
}

/* ================================================================
   Mounting: one renderer per card, running only while on screen
   ================================================================ */
const builders = { audio, clinic, tower, night };

export function startCards({ reduced = false } = {}) {
  document.querySelectorAll('[data-scene]').forEach(host => {
    try { mount(host, builders[host.dataset.scene], reduced); }
    catch (e) { console.warn('card 3D disabled:', e.message); }
  });
}

function mount(host, build, reduced) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.5 : 1.75));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, .1, 80);
  const api = build(scene, camera, renderer);
  const base = camera.userData.base, target = camera.userData.target;
  const sph = new THREE.Spherical().setFromVector3(base.clone().sub(target));
  camera.position.copy(base); camera.lookAt(target);

  const s = { px: 0, py: 0, tx: 0, ty: 0, hover: 0, th: 0 };
  host.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = host.getBoundingClientRect();
    s.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    s.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  host.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') s.th = 1; });
  host.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { s.th = 0; s.tx = s.ty = 0; } });
  host.addEventListener('click', e => {
    if (e.pointerType === 'mouse') return;
    s.th = s.th ? 0 : 1; host.classList.toggle('is-active', !!s.th);
  });

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  const seed = Math.random() * 6;
  const orbit = new THREE.Spherical();
  let raf = 0, running = false, last = performance.now(), t = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min((now - last) / 1000, .05); last = now;
    if (!reduced) t += dt;
    s.px = ease(s.px, s.tx, .06); s.py = ease(s.py, s.ty, .06);
    s.hover = ease(s.hover, s.th, .07);
    const auto = reduced ? 0 : (.5 - .5 * Math.cos(t * .5 + seed)) * .8;

    // the camera drifts and follows the pointer: real parallax, not a flat tilt
    orbit.copy(sph);
    orbit.theta += s.px * .45 + (reduced ? 0 : Math.sin(t * .25 + seed) * .22);
    orbit.phi = THREE.MathUtils.clamp(orbit.phi + s.py * .18 + (reduced ? 0 : Math.sin(t * .2 + seed) * .05), .35, 1.62);
    camera.position.setFromSpherical(orbit).add(target);
    camera.lookAt(target);

    api.update(t, dt, Math.max(s.hover, auto));
    renderer.render(scene, camera);
  };
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !running) { running = true; last = performance.now(); loop(); }
    else if (!en.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  }, { rootMargin: '100px' }).observe(host);
  host.classList.add('has-3d');
}
