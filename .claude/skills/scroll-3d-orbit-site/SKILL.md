---
name: "scroll-3d-orbit-site"
description: "Build scroll-driven 3D web pages around a user's model: orbit showcases, fly-to-destination journeys, or text-behind-object reveals. Asks for the model and scroll style first."
---

# Scroll-driven 3D sites

This skill builds pages where scrolling drives a 3D object. It always starts by asking for the model and the scroll style (§1), then builds one of the modes in §3 (or a chain of them). Everything the person might want to change later goes in one config block at the top of the generated script.

The default mode, Orbit showcase: a 3D object stays pinned in the viewport while the user scrolls. Scroll progress drives the camera around the object (full 360° or partial arcs, plus zoom-ins). At set viewpoints ("stations") the camera pauses briefly and a text panel fades in that describes what's now in view. Supporting effects: layered depth parallax, mouse/tilt nudges, Lottie accents.

## 1. Intake: ask before building

Unless the request already answers them, open with ONE round of questions: use AskUserQuestion when it's available (up to 4 questions, multiple choice, the person can always type their own answer); otherwise a short numbered list in plain text. Skip any question the request already answers. After the answers arrive, build without asking again.

**Q1. The 3D model**
- Upload a file (.glb/.gltf best; .fbx, .obj, .stl, .usdz also work)
- Paste a link
- Use a placeholder (a stand-in built from simple shapes)
- I have pre-rendered frames or a turntable video instead

**Q2. Scroll style** (give each option its one-line description)
- Orbit showcase: the camera circles the pinned object; text cards appear at set viewpoints (Mode A)
- Journey: the object travels toward a destination as you scroll, with text at milestones (Mode B)
- Text-behind reveal: giant text sits behind the object; the object moves across and covers it to transition between sections (Mode C)
- Exploded view: parts separate and come back together to show how it's built (Mode D)
Mixing is allowed: one mode per section (see "Combining" in §3).

**Q3. Sections and copy**: how many viewpoints / milestones / sections, and the heading and text for each, or "write sample copy for me".

**Q4. Platform and look**: standalone page, Webflow, or React/Next; background, fonts, brand colours; extras (hotspots, mouse-follow, intro).

Open the first progress message with a 4-line recap of the answers (model, mode, sections, platform), then build. If nobody can answer (scheduled or unattended run), use a placeholder model + Orbit showcase and say so at the top.

### Handling the model

- **Uploaded file**: copy it into the project (`assets/model.glb` in Claude Code, the working folder here). Inspect it (`npx @gltf-transform/cli inspect model.glb`: size, meshes, textures, mesh names). Over ~5 MB: compress (see Quality bar) and say so.
- **Link**, by type:
  - Direct `.glb`/`.gltf` URL: download it into the project rather than hot-linking (hot-linked models break on CORS or when the host changes). If the download is blocked, ask for the file to be uploaded instead.
  - Sketchfab, Fab, TurboSquid, CGTrader or similar model page: these need a sign-in and a licence, so ask the person to download the glTF version and upload it. Confirm the licence allows web use; credit CC-BY models on the page.
  - Spline (`my.spline.design/...` or a `.splinecode` URL): either embed with `@splinetool/viewer` / `@splinetool/runtime` and drive its camera/objects from scroll, or ask for a glTF export from Spline to use with the three.js engine.
  - Google Drive / Dropbox / OneDrive share links: usually not direct files and blocked by CORS; ask for an upload.
  - Not a model (a photo, a product page): say so, and offer image-sequence mode, layered parallax or a placeholder.
- **Other formats**: three.js has `FBXLoader`, `OBJLoader` (+`MTLLoader`), `STLLoader` and `USDZLoader`, but prefer converting once to .glb (Blender or `gltf-transform`) so the page loads one compact file.
- **Placeholder**: build a clearly generic stand-in from primitives and label it on the page as a placeholder. Never pull a random model off the web, and never recreate a trademarked product or film prop.
- **After loading**: centre and normalise the model (see engine) and log its bounding box, then tune distances and poses to the real size.

## 2. Pick the technique

| Technique | Use when | Trade-offs |
|---|---|---|
| **three.js + sticky scroll engine** (default) | Real model, exact camera choreography, hotspots, custom lighting | Most code; must manage GLB size |
| **`<model-viewer>` + scroll mapping** | Quick result, Webflow-friendly, AR for free | Less control over lighting/post-FX; camera via `cameraOrbit` string |
| **Pre-rendered image sequence on `<canvas>`** | Photoreal renders, product marketing (Apple-style), no WebGL | 100–200 frames to download; camera path fixed at render time |
| **Spline embed** | Designer wants no-code; scene built in Spline | Heavier runtime; scroll events configured in Spline |
| **Layered 2.5D parallax** | No 3D model; illustrated scenes cut into depth layers | Not true 3D; can't orbit |

**No GSAP.** GSAP is free for websites, but its licence prohibits use in no-code tools for building visual animations that compete with Webflow, and pages from this skill often feed such builders. Use the sticky scroll engine in §4 (plain JS), Lenis for smooth scrolling and Motion for UI effects, all MIT-licensed. Use GSAP only if the person explicitly asks for it on a one-off site.

## 3. Scroll modes

Every mode uses the same pinned stage, renderer, loader, damping and resize code (§4). Only the config data and the pose function change. Put each mode's config at the top of the script, with a one-line comment per field.

### Mode A: Orbit showcase

The camera orbits a pinned, mostly still object and pauses at stations; a card sits opposite the object at each. Config: `STATIONS` (`az`, `polar`, `radius`, `target`, `side`, optional hotspot). §4 is this mode in full.

### Mode B: Journey (object travels to a destination)

The object flies, drives or floats through a scene along a route; scroll moves it forward; text appears at milestones; it arrives at a visible destination (landing pad, storefront, portal, a point on a globe).

```js
// CONFIG
const ROUTE = [[0,0,0],[4,1,-6],[2,3,-14],[-3,2,-22],[0,0,-30]]; // control points, start -> destination
const MILESTONES = [0, 0.35, 0.7, 1];  // route positions (0-1) where the object pauses; one .panel each
const CAMERA = { back: 6, up: 2.2 };  // chase-camera offset behind and above the object
```

```js
const curve = new THREE.CatmullRomCurve3(ROUTE.map(p => new THREE.Vector3(...p)), false, 'centripetal');
const UP = new THREE.Vector3(0, 1, 0), camGoal = new THREE.Vector3(), lookGoal = new THREE.Vector3();
function placeAt(u) {                                  // u = position along the route, 0-1
  const p = curve.getPointAt(u), ahead = curve.getPointAt(Math.min(u + 0.01, 1));
  rig.position.copy(p); rig.lookAt(ahead);            // Object3D.lookAt aims +Z, so model front = +Z
  camGoal.copy(p).addScaledVector(curve.getTangentAt(u), -CAMERA.back).addScaledVector(UP, CAMERA.up);
  lookGoal.copy(ahead);
}
// scroll progress -> u: split the scroll evenly between milestones, apply the same HOLD + smoothstep as Mode A,
// then u = lerp(MILESTONES[i], MILESTONES[i+1], t). Each frame, damp camera.position toward camGoal and the
// look point toward lookGoal, then camera.lookAt(look point).
```

Scene dressing: `scene.fog` for depth, a ground or terrain, repeated landmarks via `InstancedMesh`, the destination object at the route's end, and optionally the route drawn as a line that fills in as you travel (`setDrawRange`). A small bank on turns (roll proportional to the turn) makes it feel alive. Pitfalls: use `getPointAt` (even speed), not `getPoint`; keep scenery off the route; on tight turns increase `back` or smooth the control points so the camera doesn't clip through things.

### Mode C: Text-behind reveal (object covers the text between sections)

Each section has a giant headline behind the object. Scrolling moves, rotates and scales the object across the headline so it hides parts of it. At each hand-off the object swells to fill the screen; while it covers everything, the headline and background colour swap; then it pulls back, revealing the next section.

Layering (plain DOM, reliable and accessible):

```html
<section class="reveal">
  <div class="reveal__stage">                                  <!-- pinned, 100svh -->
    <div class="layer-back"><h2 class="giant">BUILT LIGHT</h2>…</div>   <!-- z-index 1 -->
    <canvas id="scene" aria-hidden="true"></canvas>             <!-- z-index 2, transparent -->
    <div class="layer-front">captions, buttons</div>           <!-- z-index 3 -->
  </div>
</section>
```

The renderer uses `alpha: true` and no `scene.background`, so the object hides the giant text wherever it's drawn and the text shows through everywhere else. Give the canvas `pointer-events: none`. For a sandwich effect, put one headline line in `.layer-back` and the next in `.layer-front`.

```js
// CONFIG
const SECTIONS = [
  { bg: '#111214', pose: { x: 0,    y: 0, rotX: 0.1, rotY: 0.4, scale: 1 } },
  { bg: '#e9e4da', pose: { x: 1.2,  y: 0, rotX: 0,   rotY: 2.4, scale: 1.1 } },
  { bg: '#ff4a3d', pose: { x: -1.0, y: 0, rotX: 0.2, rotY: 4.5, scale: 0.9 } },
]; // one .giant headline per section, in order
const COVER_SCALE = 3.2; // scale at which the object fills the viewport at a hand-off
```

```js
// Keyframes for the scroll engine (§4): settle + hold per section, then a cover frame between sections
const frames = [];
SECTIONS.forEach((s, i) => {
  frames.push({ pose: s.pose, hold: 0.6 });                       // settled: headline readable
  if (i < SECTIONS.length - 1) frames.push({ pose: { x: 0, y: 0, rotX: 0, rotY: s.pose.rotY + Math.PI,
                                                     scale: COVER_SCALE }, hold: 0.15, swap: true });
});
function onScroll() {
  const { pose, index } = keyframes(scrollProgress(track), frames);
  goal = pose;                                                     // damped onto the outer rig each frame
  setSection(frames.filter((f, j) => f.swap && index >= j).length); // swap headline + bg while covered
}
```

Normalise the model on an inner group and animate the outer `rig`, so the scale tween doesn't fight the normalisation. `setSection(i)` crossfades the giant headlines and the stage background. Check cover: at the cover pose, project the bounding box's 8 corners; if they don't span the whole screen (-1 to 1 on both axes), raise `COVER_SCALE` or hide the edges with a `clip-path: circle()` colour wipe from the object's centre. If the text must wrap around the object in true 3D (partly in front, partly behind), render it in three.js (`troika-three-text`) and keep a visually hidden DOM copy for accessibility. Mobile: `.giant{font-size:clamp(64px,18vw,240px);line-height:.85}`.

### Mode D: Exploded view

Parts slide apart along their own axes as you scroll, labels attach to them, then they reassemble. Needs a model with separate, named meshes (list them with `model.traverse`; ask the person which part is which if the names are cryptic). Config: `PARTS = [{ name: 'Lid', offset: [0, 1.2, 0], label: 'Aluminium lid' }, …]`; each part's position = rest + offset × explode, where explode goes 0 → 1 → 0 across the section. Pairs well with a slow Mode A orbit.

### Combining modes

A page can chain modes as separate pinned sections (e.g., Mode C hero → Mode A orbit → Mode B journey to the call to action). Keep ONE renderer on a fixed full-screen canvas behind all sections and switch which mode's pose function drives the rig according to which section's track is in view (its progress is between 0 and 1); don't create several WebGL contexts.

## 4. Shared engine (three.js + sticky scroll engine, Mode A reference)

Modes B–D reuse everything here except `STATIONS`/`poseAt` and the panel logic.

Page structure:

```html
<section class="orbit">                 <!-- tall scroll track; height set by JS -->
  <div class="orbit__stage">           <!-- position: sticky; top: 0; height: 100svh -->
    <canvas id="scene" aria-hidden="true"></canvas>
    <article class="panel" data-side="left"><h2>…</h2><p>…</p></article>
    <!-- one .panel per station, in station order -->
  </div>
</section>
```

Keep all copy as real HTML (readable and indexable without WebGL); the canvas is decorative.

Stations are data, not code. Use **cumulative** azimuth angles (0, 90, 180, 270, 360) so a full revolution is explicit and never wraps the short way:

```js
const STATIONS = [
  { az:   0, polar: 72, radius: 7,   target: [0, 0.5, 0] },   // hero, 3/4 front
  { az:  80, polar: 80, radius: 5,   target: [0.6, 0.4, 0] }, // side detail
  { az: 180, polar: 65, radius: 6,   target: [0, 0.6, 0] },   // rear
  { az: 290, polar: 35, radius: 4,   target: [0, 1, 0.3] },   // top close-up
  { az: 360, polar: 75, radius: 8.5, target: [0, 0.5, 0] },   // pull-back finale
];
```

Setup:

```html
<script type="importmap">{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
```

```js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.querySelector('.orbit__stage');
const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

// Load, centre and normalise the model inside a wrapper group
const rig = new THREE.Group(); scene.add(rig);
new GLTFLoader().load(MODEL_URL, ({ scene: model }) => {
  const box = new THREE.Box3().setFromObject(model);
  model.position.sub(box.getCenter(new THREE.Vector3()));
  rig.scale.setScalar(4 / box.getSize(new THREE.Vector3()).length());
  rig.add(model);
  document.body.classList.add('model-ready');
});

// Scroll progress -> camera pose, with a dwell at each station
const HOLD = 0.3; // share of each segment spent parked (split across both ends)
const lerp = THREE.MathUtils.lerp;
function poseAt(p) {
  const x = p * (STATIONS.length - 1);
  const i = Math.min(Math.floor(x), STATIONS.length - 2);
  let t = THREE.MathUtils.clamp((x - i - HOLD / 2) / (1 - HOLD), 0, 1);
  t = t * t * (3 - 2 * t); // smoothstep
  const a = STATIONS[i], b = STATIONS[i + 1];
  return { az: lerp(a.az, b.az, t), polar: lerp(a.polar, b.polar, t),
           radius: lerp(a.radius, b.radius, t),
           target: a.target.map((v, k) => lerp(v, b.target[k], t)) };
}

// Damped follow so scroll jitter never reaches the camera
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let goal = poseAt(0), cur = structuredClone(goal);
const sph = new THREE.Spherical(), tgt = new THREE.Vector3(), clock = new THREE.Clock();
function tick() {
  const k = reduce ? 1 : 1 - Math.exp(-clock.getDelta() * 6);
  for (const key of ['az', 'polar', 'radius']) cur[key] += (goal[key] - cur[key]) * k;
  cur.target = cur.target.map((v, j) => v + (goal.target[j] - v) * k);
  tgt.fromArray(cur.target);
  sph.set(cur.radius, THREE.MathUtils.degToRad(cur.polar), THREE.MathUtils.degToRad(cur.az));
  camera.position.setFromSpherical(sph).add(tgt);
  camera.lookAt(tgt);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

function resize() {
  const { width, height } = stage.getBoundingClientRect();
  renderer.setSize(width, height, false);
  camera.aspect = width / height; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize(); tick();

// Scroll engine: tall track + sticky stage; progress 0-1 comes from the track's position
const track = document.querySelector('.orbit');
const panels = [...document.querySelectorAll('.panel')];
const STEP = 1.2; // viewport heights of scrolling per station-to-station move
const layoutTrack = () => { track.style.height = `${innerHeight * (1 + (STATIONS.length - 1) * STEP)}px`; };
function scrollProgress(el) {
  const span = el.offsetHeight - innerHeight;
  return span > 0 ? THREE.MathUtils.clamp(-el.getBoundingClientRect().top / span, 0, 1) : 0;
}
function onScroll() {
  const p = scrollProgress(track);
  goal = poseAt(p);
  const x = p * (STATIONS.length - 1);
  panels.forEach((el, i) => el.classList.toggle('is-active', Math.abs(x - i) < 0.35));
}
layoutTrack(); onScroll();
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { layoutTrack(); onScroll(); });
// Jump to station i:
// scrollTo({ top: track.offsetTop + i / (STATIONS.length - 1) * (track.offsetHeight - innerHeight), behavior: 'smooth' });

// Generic keyframes for Modes B-D: frames = [{ pose: { key: number | [x, y, z] }, hold?: 0-1 }], evenly spaced in scroll
function keyframes(p, frames) {
  const x = p * (frames.length - 1), i = Math.min(Math.floor(x), frames.length - 2);
  const h = frames[i].hold ?? HOLD;
  let t = THREE.MathUtils.clamp((x - i - h / 2) / (1 - h), 0, 1);
  t = t * t * (3 - 2 * t);
  const a = frames[i].pose, b = frames[i + 1].pose, pose = {};
  for (const k in a) pose[k] = Array.isArray(a[k]) ? a[k].map((v, j) => lerp(v, b[k][j], t)) : lerp(a[k], b[k], t);
  return { pose, index: x };
}
```

Stage CSS: `.orbit__stage{position:sticky;top:0;height:100svh;overflow:hidden}`. Sticky stops working if any ancestor has `overflow: hidden`; use `overflow-x: clip` on `body` instead.

Panel CSS: `.panel{position:absolute;opacity:0;transform:translateY(24px);transition:opacity .5s,transform .5s}` `.panel.is-active{opacity:1;transform:none}`. Place panels with `data-side` and shift that station's `target` toward the panel side so the model sits in the opposite half of the frame and never sits under the text.

**Hotspots** (labels stuck to a part of the model): store a 3D point per hotspot, each frame `v.copy(point).project(camera)`, then position the HTML label at `((v.x+1)/2*w, (1-v.y)/2*h)`; hide it when `v.z > 1` or the point faces away.

## 5. Alternative implementations

**`<model-viewer>`**: load `https://unpkg.com/@google/model-viewer/dist/model-viewer.min.js`; remove `camera-controls` (or set `disable-zoom` and keep it only on desktop), set `interaction-prompt="none"`, and in `onScroll` set `mv.cameraOrbit = `${az}deg ${polar}deg ${radius}m`` and `mv.cameraTarget = `${x}m ${y}m ${z}m``. Its `interpolation-decay` attribute provides the damping.

**Image sequence**: render N frames (120–180, WebP, ~1600px wide) of the turntable/camera path in Blender. Preload into `Image` objects, then on scroll draw frame `Math.round(progress * (N - 1))` onto a canvas with cover-fit. Show the first frame as a poster immediately; load the rest progressively.

**Layered parallax** (no model): cut the scene into depth layers (far background → clouds → midground → foreground), absolutely position them in one container, and translate each by `scrollY * depth` (e.g., 0.1 far … 0.8 near), plus a small `mousemove` offset scaled by the same depth. Use `transform: translate3d` only, with `will-change: transform`.

## 6. Delivery

In every case, start the script with a CONFIG area holding `MODEL_URL`, the mode's data (`STATIONS` / `ROUTE` + `MILESTONES` / `SECTIONS` / `PARTS`), colours and timings, with short comments, so the person can change the page later without reading the engine.

- **In the Claude app (default)**: one self-contained HTML page (markup, CSS and JS in one file, libraries from a CDN), published as an artifact. The artifact can't fetch from other hosts, so publish the model as a file of the artifact next to index.html; if that's refused, embed it as a base64 `data:` URI (keep it under ~10 MB). Never hot-link the model.
- **In Claude Code**: write `index.html` and `assets/model.glb` into the project, start a local server (`npx serve .` or `python3 -m http.server`) and give the person the localhost URL; a real .glb won't load from a double-clicked file. If a browser tool is connected (Claude in Chrome, a Playwright MCP server), use it for the verify step; otherwise list the scroll positions for the person to check.
- **Webflow**: put the canvas/stage in an Embed element and the script in page custom code (before `</body>`); if the script is long, host it as an external file. Webflow's asset manager doesn't take .glb files, so host the model on a CORS-enabled CDN (jsDelivr via GitHub, R2, S3). One reference site worked around this by uploading `model.glb.txt`; that's fragile, so treat it as a last resort.
- **React/Next**: `@react-three/fiber` + `@react-three/drei` (`useGLTF`, `ScrollControls`/`useScroll`) or the same vanilla code in a `useEffect` with cleanup (remove the scroll and resize listeners, `renderer.dispose()`).

## 7. Quality bar

- **Performance**: GLB under ~5 MB (compress with `gltf-transform` using Meshopt/Draco + KTX2/WebP textures; add the matching decoder loader). Cap pixel ratio at 2 (1.5 on mobile). Pause rendering when the section is offscreen.
- **Loading**: show a poster image or skeleton until `model-ready`; never show a blank stage.
- **Mobile**: use `100svh`, a shorter scroll track, fewer stations or the image-sequence fallback on low-end devices, and panels stacked at the bottom of the screen.
- **Reduced motion**: with `prefers-reduced-motion`, cut between stations (no orbit tweening) and disable mouse/tilt effects.
- **Smooth scroll**: Lenis (MIT) is optional; if used, call `onScroll` from `lenis.on('scroll', onScroll)` and drive `lenis.raf(time)` from the render loop.

## 8. Verify before handing over

Open the page and screenshot it at each station's scroll position (and between two stations) on desktop and a mobile viewport. Check: the model is framed and never hidden behind text, each panel appears at its station only, the orbit goes the intended direction, there's no jump where the stage starts and stops sticking, and the console is free of errors.

Mode-specific checks: **B**: the model faces its direction of travel, the camera never clips scenery, the destination is visible at the end. **C**: screenshot every hand-off; the object fully covers the screen at the moment the headline and background swap, and each headline is readable around the object in its settled pose. **D**: parts separate without overlapping each other or the labels, and reassemble exactly.

## Reference notes (from inspecting the person's examples)

- **gb-afterlife.webflow.io**: the only reference with a real 3D model: Google `<model-viewer>` loading an Ecto-1 GLB, with `cameraOrbit` driven by **mouse position and device accelerometer**, not scroll. Also uses luxy.js smooth scroll, Lottie animations and Webflow interactions. Use it as the model for the visual feel; the scroll-orbit mapping in this skill is the upgrade.
- **parallax-bgsprod.webflow.io**: hero built from ~19 stacked WebP depth layers (hero-01…11 + cloud1…8), moved by Webflow page-scroll and mouse-move interactions. This is the layered-parallax recipe.
- **scroll-parallax-animation.webflow.io**: minimal four-layer parallax cloneable around a "Welcome" heading.
- **the-goonies.webflow.io**: storytelling page: Webflow scroll-into-view reveals, a sticky section, draggable video windows, SoundCloud audio. Useful pattern for the text reveals between 3D moments.