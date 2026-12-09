import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

/* Soft contact shadow, drawn once and reused */
let shadowTex;
function contactShadow(w, d, opacity = .5) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(.45, 'rgba(0,0,0,.45)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
const ease = (a, b, k) => a + (b - a) * k;

/* ---------- Tidewater Audio: finish samples for a configurator ---------- */
function audio(scene, camera) {
  scene.background = new THREE.Color('#17171d');
  camera.position.set(0, 1.6, 8.2); camera.lookAt(0, .45, 0);

  const finishes = [
    new THREE.MeshPhysicalMaterial({ color: '#ff6a1f', metalness: .85, roughness: .28, clearcoat: .6, clearcoatRoughness: .15 }),
    new THREE.MeshPhysicalMaterial({ color: '#d4d7de', metalness: 1, roughness: .32 }),
    new THREE.MeshPhysicalMaterial({ color: '#1d1d23', metalness: .2, roughness: .55, clearcoat: .35, clearcoatRoughness: .4 }),
    new THREE.MeshPhysicalMaterial({ color: '#8fa7c9', metalness: .9, roughness: .22 }),
  ];
  const geo = new THREE.SphereGeometry(1, 64, 48);
  const group = new THREE.Group(); scene.add(group);

  const items = [
    { x: -1.75, r: .55, mat: 1 }, { x: 0, r: 1, mat: 0 }, { x: 1.75, r: .55, mat: 2 },
  ].map(o => {
    const m = new THREE.Mesh(geo, finishes[o.mat].clone());
    m.scale.setScalar(o.r); m.position.set(o.x, o.r, 0);
    const sh = contactShadow(o.r * 3, o.r * 3, .7); sh.position.set(o.x, .002, 0);
    group.add(m, sh);
    return { ...o, mesh: m, shadow: sh };
  });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.4, 96),
    new THREE.MeshPhysicalMaterial({ color: '#1c1c23', metalness: .2, roughness: .45 }));
  floor.rotation.x = -Math.PI / 2; group.add(floor);

  const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(-3, 5, 4); scene.add(key);

  let idx = 0, timer = 0;
  const target = new THREE.Color(), hero = items[1].mesh.material;
  return {
    update(t, dt, hover, px) {
      group.rotation.y = ease(group.rotation.y, px * .45, .06);
      items.forEach((o, i) => {
        const lift = hover * (.25 + i * .05) + Math.sin(t * 1.2 + i) * .04;
        o.mesh.position.y = o.r + lift;
        o.shadow.material.opacity = .7 - lift * .9;
        o.shadow.scale.setScalar(1 + lift * .6);
      });
      timer += dt;
      if (timer > (hover > .9 ? 1.1 : 2.4)) { timer = 0; idx = (idx + 1) % finishes.length; }
      const f = finishes[idx];
      target.copy(f.color);
      hero.color.lerp(target, .08);
      hero.metalness = ease(hero.metalness, f.metalness, .08);
      hero.roughness = ease(hero.roughness, f.roughness, .08);
    },
  };
}

/* ---------- Halden Clinic: porcelain, glass, enamel ---------- */
function clinic(scene, camera) {
  scene.background = new THREE.Color('#d7e7e6');
  camera.position.set(0, 1.4, 8.5); camera.lookAt(0, .9, 0);

  const g = new THREE.Group(); scene.add(g);
  const porcelain = new THREE.MeshPhysicalMaterial({ color: '#f6f7f5', roughness: .18, clearcoat: 1, clearcoatRoughness: .05, sheen: .4, sheenColor: '#cfe6e3' });
  const capsule = new THREE.Mesh(new THREE.CapsuleGeometry(.62, 1.2, 16, 48), porcelain);
  capsule.position.set(-.55, 1.22, -.2);
  const pebble = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48),
    new THREE.MeshPhysicalMaterial({ color: '#f3c3cf', roughness: .3, clearcoat: .8, clearcoatRoughness: .1 }));
  pebble.scale.set(.62, .4, .55); pebble.position.set(1.25, .4, .1);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(.55, 64, 48),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: 1.1, roughness: .04, ior: 1.45, attenuationColor: '#bfe3df', attenuationDistance: 2.5 }));
  glass.position.set(.45, .55, 1.1);

  const s1 = contactShadow(2.4, 2.4, .45); s1.position.set(-.55, .002, -.2);
  const s2 = contactShadow(2, 1.6, .3); s2.position.set(1.25, .002, .1);
  const s3 = contactShadow(1.6, 1.6, .22); s3.position.set(.45, .002, 1.1);
  g.add(capsule, pebble, glass, s1, s2, s3);

  const key = new THREE.DirectionalLight('#ffffff', 1.6); key.position.set(-4, 6, 5); scene.add(key);

  return {
    update(t, dt, hover, px) {
      g.rotation.y = ease(g.rotation.y, px * .35, .06);
      // glass sphere rolls across the front on hover
      const x = .45 - hover * 1.3;
      glass.position.x = ease(glass.position.x, x, .08);
      glass.rotation.z = -glass.position.x / .55;
      s3.position.x = glass.position.x;
      capsule.rotation.z = Math.sin(t * .6) * .04;
    },
  };
}

/* ---------- Moss & Meridian: twisting tower of glass and stone ---------- */
function tower(scene, camera) {
  scene.background = new THREE.Color('#c3c9b4');
  camera.position.set(0, 3.4, 12.5); camera.lookAt(0, 1.75, 0);

  const glass = new THREE.MeshPhysicalMaterial({ color: '#eef3ec', transmission: 1, thickness: 1.2, roughness: .16, ior: 1.45, attenuationColor: '#86a37f', attenuationDistance: 1.5 });
  const stone = new THREE.MeshPhysicalMaterial({ color: '#f1eee6', roughness: .7 });
  const accent = new THREE.MeshPhysicalMaterial({ color: '#ff7a2f', roughness: .35, clearcoat: .6 });
  const slab = new RoundedBoxGeometry(2.1, .2, 1.35, 4, .06);
  const plate = new RoundedBoxGeometry(2.25, .05, 1.5, 2, .02);

  const g = new THREE.Group(); scene.add(g);
  const floors = [];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const f = new THREE.Group();
    const body = new THREE.Mesh(slab, i === N - 1 ? accent : glass);
    const p = new THREE.Mesh(plate, stone); p.position.y = -.125;
    f.add(body, p);
    g.add(f);
    floors.push(f);
  }
  const sh = contactShadow(4.8, 3.8, .55); sh.position.y = .002; g.add(sh);

  const key = new THREE.DirectionalLight('#fff6ea', 2); key.position.set(-5, 8, 4); scene.add(key);

  let spread = 0;
  return {
    update(t, dt, hover, px) {
      spread = ease(spread, hover, .07);
      const gap = .3 + spread * .16;
      const twist = .1 + spread * .07;
      floors.forEach((f, i) => {
        f.position.y = .15 + i * gap;
        f.rotation.y = i * twist + Math.sin(t * .4) * .05;
      });
      g.rotation.y = ease(g.rotation.y, px * .5 + t * .08, .06);
    },
  };
}

/* ---------- Sleepline: a satin moon in a dim room ---------- */
function night(scene, camera, renderer) {
  scene.background = new THREE.Color('#120d2a');
  scene.environmentIntensity = .12;
  camera.position.set(0, 0, 8); camera.lookAt(0, 0, 0);

  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.35, 96, 64),
    new THREE.MeshPhysicalMaterial({ color: '#f5ead6', roughness: .75 }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.15, .012, 16, 200),
    new THREE.MeshPhysicalMaterial({ color: '#d8c7ff', metalness: 1, roughness: .2, emissive: '#3a2d7a', emissiveIntensity: .6 }));
  ring.rotation.set(1.25, .2, .3);
  scene.add(moon, ring);

  // a faint halo behind the moon
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g2 = c.getContext('2d'); const grd = g2.createRadialGradient(128, 128, 40, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,214,160,.35)'); grd.addColorStop(1, 'rgba(255,214,160,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 256, 256);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 6.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  halo.position.z = -1.5; scene.add(halo);

  const sun = new THREE.DirectionalLight('#ffe7c4', 6.5); scene.add(sun);
  const fill = new THREE.DirectionalLight('#6a5cff', .12); fill.position.set(3, -2, 2); scene.add(fill);

  let phase = 0;
  return {
    update(t, dt, hover, px, py) {
      phase = ease(phase, hover, .05);
      const a = -1.35 + phase * 1.25 + px * .25;   // light swings round: crescent → full
      sun.position.set(Math.sin(a) * 5, 1.5 + py, Math.cos(a) * 5);
      halo.material.opacity = .45 + phase * .55;
      moon.rotation.y = t * .05;
      ring.rotation.z = .3 + t * .1;
      moon.position.y = Math.sin(t * .5) * .06;
    },
  };
}

const builders = { audio, clinic, tower, night };

export function startCards({ reduced = false } = {}) {
  const hosts = [...document.querySelectorAll('[data-scene]')];
  hosts.forEach(host => {
    try { mount(host, builders[host.dataset.scene], reduced); }
    catch (e) { console.warn('card 3D disabled:', e.message); }
  });

  function mount(host, build, reduced) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    pmrem.dispose();
    const camera = new THREE.PerspectiveCamera(30, 4 / 3, .1, 60);
    const api = build(scene, camera, renderer);

    const s = { px: 0, py: 0, tx: 0, ty: 0, hover: 0, th: 0 };
    host.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = host.getBoundingClientRect();
      s.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      s.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
    });
    host.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') s.th = 1; });
    host.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { s.th = 0; s.tx = s.ty = 0; } });
    // touch: tap toggles the interaction
    host.addEventListener('click', e => { if (e.pointerType !== 'mouse') { s.th = s.th ? 0 : 1; host.classList.toggle('is-active', !!s.th); } });

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(host);
    resize();

    let raf = 0, running = false, last = performance.now(), t = 0;
    const seed = Math.random() * 6;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now(); const dt = Math.min((now - last) / 1000, .05); last = now;
      if (!reduced) t += dt;
      s.px = ease(s.px, s.tx, .08); s.py = ease(s.py, s.ty, .08);
      s.hover = ease(s.hover, s.th, .08);
      // gentle automatic loop so each scene is alive before anyone touches it
      const auto = reduced ? 0 : (.5 - .5 * Math.cos(t * .55 + seed)) * .85;
      api.update(t, dt, Math.max(s.hover, auto), s.px + (reduced ? 0 : Math.sin(t * .3 + seed) * .35 * (1 - s.hover)), s.py);
      renderer.render(scene, camera);
    };
    const io = new IntersectionObserver(([en]) => {
      if (en.isIntersecting && !running) { running = true; last = performance.now(); loop(); }
      else if (!en.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
    }, { rootMargin: '100px' });
    io.observe(host);
    host.classList.add('has-3d');
  }
}
