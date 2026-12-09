const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;

document.getElementById('year').textContent = new Date().getFullYear();

/* ---------- Page-load sequence ---------- */
const ready = () => requestAnimationFrame(() => document.body.classList.add('loaded'));
if (document.fonts && document.fonts.ready) {
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 800))]).then(ready);
} else ready();

/* ---------- 3D pearl (loaded after first paint) ---------- */
const canvas = document.getElementById('pearl');
const boot = () => import('./scene.js')
  .then(m => m.startScene(canvas, { reduced }))
  .catch(err => { console.warn('3D disabled:', err.message); root.classList.add('no-webgl'); });
('requestIdleCallback' in window) ? requestIdleCallback(boot, { timeout: 600 }) : setTimeout(boot, 60);

/* ---------- Nav: colour follows what's under it ---------- */
const nav = document.getElementById('nav');
const lightSections = [...document.querySelectorAll('.work, .services, .process')];
function updateNav() {
  const y = nav.offsetHeight / 2;
  const onLight = lightSections.some(s => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom >= y; });
  nav.classList.toggle('on-light', onLight);
  nav.classList.toggle('scrolled', scrollY > 40);
}

/* ---------- Process rail fills with scroll ---------- */
const steps = document.querySelector('.steps');
const stepItems = [...steps.children];
function updateRail() {
  const r = steps.getBoundingClientRect();
  const p = Math.min(Math.max((innerHeight * .85 - r.top) / (r.height + innerHeight * .3), 0), 1);
  steps.style.setProperty('--progress', (p * 100).toFixed(1) + '%');
  stepItems.forEach((li, i) => li.classList.toggle('is-on', p * stepItems.length > i + .15));
}

let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => { updateNav(); updateRail(); ticking = false; });
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- Mobile menu ---------- */
const menuBtn = document.getElementById('menuBtn');
const links = document.getElementById('navLinks');
function setMenu(open) {
  links.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.querySelector('.sr').textContent = open ? 'Close menu' : 'Open menu';
  document.body.style.overflow = open ? 'hidden' : '';
}
menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
links.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

/* ---------- Project scenes: load when the work section comes near ---------- */
const work = document.getElementById('work');
const cardsIO = new IntersectionObserver(([en]) => {
  if (!en.isIntersecting) return;
  cardsIO.disconnect();
  import('./cards.js').then(m => m.startCards({ reduced })).catch(err => console.warn('Card 3D disabled:', err.message));
}, { rootMargin: '600px 0px' });
cardsIO.observe(work);

/* ---------- Services: pearl swarm takes the shape of the open service ---------- */
const swarmHost = document.getElementById('swarm');
const swarmCap = document.getElementById('swarmCap');
const services = [...document.querySelectorAll('.acc details')];
let swarm = null, current = 0;
const show = n => {
  current = n;
  swarmCap.textContent = services[n].querySelector('.acc-title').textContent;
  swarm && swarm.setShape(n);
};
services.forEach((d, i) => d.addEventListener('toggle', () => {
  if (d.open) show(i);
}));
// while every service is closed, the swarm cycles through all four on its own
setInterval(() => {
  if (swarm && !document.hidden && !services.some(d => d.open)) show((current + 1) % services.length);
}, 4200);
const swarmIO = new IntersectionObserver(([en]) => {
  if (!en.isIntersecting) return;
  swarmIO.disconnect();
  import('./particles.js').then(m => { swarm = m.startSwarm(swarmHost, { reduced }); swarm.setShape(current); })
    .catch(err => console.warn('Swarm disabled:', err.message));
}, { rootMargin: '600px 0px' });
swarmIO.observe(swarmHost);

/* ---------- Magnetic buttons ---------- */
if (finePointer && !reduced) {
  document.querySelectorAll('.btn, .mail').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${x * .25}px, ${y * .35}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
