import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';

/*
  A swarm of small pearls that re-forms into one shape per service:
  0 3D websites        → a rippling browser-window plane
  1 Configurators      → a breathing sphere
  2 Brand worlds       → a spiral galaxy
  3 Motion systems     → a double helix
*/
export function startSwarm(host, { reduced = false } = {}) {
  const small = innerWidth < 700;
  const N = small ? 420 : 700;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 50);
  camera.position.set(0, 0, 9);

  const geo = new THREE.SphereGeometry(1, 16, 12);
  const mat = new THREE.MeshPhysicalMaterial({ roughness: .22, metalness: .1, clearcoat: 1, clearcoatRoughness: .1, sheen: .5, sheenColor: '#F2C9D3' });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const group = new THREE.Group(); group.add(mesh); scene.add(group);

  // palette: mostly pearl, then shell pink, a little ultramarine, a few signal orange
  const pal = [
    [new THREE.Color('#EEEDF4'), .55],
    [new THREE.Color('#F2C9D3'), .25],
    [new THREE.Color('#8f98ff'), .14],
    [new THREE.Color('#FF7A2F'), .06],
  ];
  const sizes = new Float32Array(N), seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let r = Math.random(), c = pal[0][0];
    for (const [col, w] of pal) { if (r < w) { c = col; break; } r -= w; }
    mesh.setColorAt(i, c);
    seeds[i] = Math.random();
    sizes[i] = (c === pal[3][0][0] ? .075 : .045) + Math.random() * .035;
  }
  mesh.instanceColor.needsUpdate = true;

  const key = new THREE.DirectionalLight('#ffffff', 1.6); key.position.set(-3, 4, 5); scene.add(key);

  // ---------- formations ----------
  const golden = Math.PI * (3 - Math.sqrt(5));
  const shapes = [
    (i, t, out) => { // rippling plane, like a browser window
      const cols = Math.ceil(Math.sqrt(N * 1.45)), rows = Math.ceil(N / cols);
      const cx = i % cols, cy = Math.floor(i / cols);
      const x = (cx / (cols - 1) - .5) * 4.6, y = (cy / (rows - 1) - .5) * 3.1;
      const z = Math.sin(x * 1.6 + t * 1.4) * .32 + Math.cos(y * 2 + t * 1.1) * .22;
      return out.set(x, y, z);
    },
    (i, t, out) => { // breathing sphere
      const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = golden * i;
      const R = 1.75 + Math.sin(t * 1.3 + y * 4) * .09;
      return out.set(Math.cos(th) * r * R, y * R, Math.sin(th) * r * R);
    },
    (i, t, out) => { // spiral galaxy
      const arm = i % 3, k = i / N;
      const rad = .25 + k * 2.4;
      const a = arm * (Math.PI * 2 / 3) + rad * 1.9 - t * .35;
      const j = (seeds[i] - .5) * .35;
      return out.set(Math.cos(a) * rad + j, (seeds[(i * 7) % N] - .5) * .25 * (1.4 - k), Math.sin(a) * rad + j);
    },
    (i, t, out) => { // double helix
      const strand = i % 2, k = Math.floor(i / 2) / (N / 2);
      const y = (k - .5) * 4.4;
      const a = k * Math.PI * 6 + strand * Math.PI + t * .8;
      const r = (i % 9 === 0) ? .55 * seeds[i] : 1.05;   // a few "rungs" inside
      return out.set(Math.cos(a) * r, y, Math.sin(a) * r);
    },
  ];
  const tilts = [[-.35, .25], [.2, 0], [.9, 0], [.15, .5]];

  const pos = Array.from({ length: N }, () => new THREE.Vector3((Math.random() - .5) * 6, (Math.random() - .5) * 6, (Math.random() - .5) * 6));
  const tmp = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  let shape = 0, changedAt = 0;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  host.addEventListener('pointermove', e => {
    const r = host.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  host.addEventListener('pointerleave', () => { pointer.tx = pointer.ty = 0; });

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w / h < .9 ? 11 : 9;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host); resize();

  let raf = 0, running = false, last = performance.now(), t = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min((now - last) / 1000, .05); last = now;
    if (!reduced) t += dt;
    const since = t - changedAt;

    pointer.x += (pointer.tx - pointer.x) * .06;
    pointer.y += (pointer.ty - pointer.y) * .06;
    const [rx, ry] = tilts[shape];
    group.rotation.x += (rx + pointer.y * .25 - group.rotation.x) * .05;
    group.rotation.y += (ry + pointer.x * .4 + (shape === 1 ? t * .15 : 0) - group.rotation.y) * .05;

    for (let i = 0; i < N; i++) {
      shapes[shape](i, t, tmp);
      // staggered arrival: each pearl leaves a little later than the last
      const delay = seeds[i] * .6;
      const k = since < delay ? .015 : reduced ? 1 : .09;
      pos[i].lerp(tmp, k);
      const s = sizes[i] * (1 + Math.sin(t * 2 + seeds[i] * 20) * .12);
      m4.compose(pos[i], q, sc.setScalar(s));
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !running) { running = true; last = performance.now(); loop(); }
    else if (!en.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  }, { rootMargin: '80px' }).observe(host);
  host.classList.add('has-3d');

  return {
    setShape(n) {
      if (n === shape || !shapes[n]) return;
      shape = n; changedAt = t;
    },
  };
}
