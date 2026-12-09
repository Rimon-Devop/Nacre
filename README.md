# Nacre: a real-time 3D studio site

A single-page website with a WebGL hero: an iridescent, morphing pearl that leans toward your cursor, follows you as you scroll, and rises behind the contact section.

## Features
- Real-time 3D pearl built with Three.js and a custom GLSL shader (simplex-noise morphing, thin-film iridescence, pointer bulge)
- Cards that tilt in 3D with layered parallax depth and a moving glare
- Variable-font animation on load and on hover
- Fully responsive, with a mobile menu and touch-friendly layout
- Fast loading: no framework, no build step. The 3D scene loads after first paint and pauses when hidden or covered
- Accessible: keyboard focus styles, skip link, `prefers-reduced-motion` respected, and a CSS fallback when WebGL is unavailable

## Run locally
Any static server works:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy
Push to GitHub, then go to **Settings → Pages → Deploy from branch → main / (root)**.

## Structure
```
index.html        page markup
css/style.css     design tokens, layout, responsive rules
js/main.js        UI: nav, menu, card tilt, magnetic buttons, scroll progress
js/scene.js       Three.js scene and shaders
vendor/           Three.js r170 (bundled locally for speed)
```
