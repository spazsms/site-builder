# scroll-3d-orbit-site: guide

This skill builds websites where scrolling moves a 3D object. Claude asks for your model and the scroll style you want, then builds the page.

| Scroll style | What it does |
|---|---|
| **Orbit showcase** (Mode A) | The object stays in place while the camera circles it. A text card appears at each viewpoint. |
| **Journey** (Mode B) | The object travels along a route toward a destination as you scroll, with text at stops along the way. |
| **Text-behind reveal** (Mode C) | Giant text sits behind the object. The object moves across and covers it, and the next section swaps in while the screen is covered. |
| **Exploded view** (Mode D) | Parts separate to show how the object is built, then come back together. |

You can also use a different style for each section of the same page.

---

## 1. Get the skill

See the main [skills README](../README.md#2-getting-a-skill) for installing it in the Claude app or Claude Code.

---

## 2. Use the skill

### Start it

**Slash command (Claude Code):**
```
/scroll-3d-orbit-site
```
You can add whatever you already know after the name:
```
/scroll-3d-orbit-site text-behind reveal, model is assets/shoe.glb, dark background
```

**Plain request (any app):**
> Build a scroll-driven 3D page for my sneaker where the camera orbits it and shows text at each viewpoint.

### Answer the intake questions

Claude asks one round of up to four questions and skips any you've already answered:

1. **Model:** upload a file, paste a link, use a placeholder, or use pre-rendered frames
2. **Scroll style:** orbit, journey, text-behind reveal, exploded view, or a mix
3. **Sections and text:** how many, and what each one says (or "write sample copy for me")
4. **Platform and look:** standalone page, Webflow or React; colours, fonts, extras

Then it builds without asking again. If nobody is there to answer, it uses a placeholder model with the orbit style and tells you so.

### A good prompt

Station lists give Claude the most to work with: which angle goes with which piece of text.

```
Build a scroll-driven 3D page for [object].
Model: [file / link / "use a placeholder"]
Scroll style: orbit showcase
Stations:
1. Front three-quarter view: "Heading" + one line of copy
2. Side close-up of [part]: "..."
3. Rear: "..."
4. Top-down: "..."
5. Pull back for the finale
Look: dark studio background, white sans-serif, text opposite the model.
Platform: Webflow embed.
```

---

## 3. Providing your 3D model

| You have... | What happens |
|---|---|
| A **.glb / .gltf** file | Best option. Upload it, or put it in `assets/` in Claude Code. |
| **.fbx / .obj / .stl / .usdz** | Works. Claude may convert it to .glb so the page loads faster. |
| A direct **.glb link** | Claude downloads it into the project instead of loading it from the link. |
| A **Sketchfab / Fab / TurboSquid** page | Download the glTF version yourself (these sites need a sign-in), then upload it. Make sure the licence allows use on a website. |
| A **Spline** link | Claude either embeds the Spline scene or asks you to export it as glTF from Spline. |
| A **Google Drive / Dropbox** link | These usually can't be read directly. Upload the file instead. |
| Nothing yet | Ask for a placeholder. Claude builds a stand-in from simple shapes, and you swap in the real model later. |

Keep models under about **5 MB**. Claude can compress bigger ones.

---

## 4. Viewing the result

| Where | What you get | How to view it |
|---|---|---|
| Claude app | A published **artifact** (private to you until you share it) | Open the card in the chat |
| Claude Code | `index.html` + `assets/model.glb` in your project | Run a local server and open the address it prints |

A local server is needed for real models. Browsers won't load a .glb file from a double-clicked HTML file:
```
npx serve .
# or
python3 -m http.server
```

If Claude Code has a browser tool connected (Claude in Chrome or a Playwright MCP server), it screenshots each viewpoint to check its work. Otherwise, scroll through the page yourself.

---

## 5. Changing the page afterwards

Every generated page starts its script with a **CONFIG** block, so you can make changes without reading the rest of the code:

```js
const MODEL_URL = 'assets/model.glb';
const STATIONS = [
  { az: -35, polar: 68, radius: 10, target: [0, 0.05, 0], side: 'left' },
  // ...
];
```

| Field | Meaning |
|---|---|
| `az` | Angle around the object, in degrees. The numbers keep counting up, so -35 to 325 is one full turn. |
| `polar` | Camera height: 0 is straight above, 90 is level, above 90 looks up from below |
| `radius` | Camera distance from the object |
| `target` | The point the camera looks at, as [x, y, z] |
| `side` | Which side the text card goes on. The model shifts to the other side. |

The journey style uses `ROUTE` + `MILESTONES` instead, the text-behind reveal uses `SECTIONS` + `COVER_SCALE`, and the exploded view uses `PARTS`.

---

## 6. Updating the skill

See [Keeping things up to date](../README.md#5-keeping-things-up-to-date) in the main README.

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| Blank stage, model doesn't load | Open the page through a local server, not by double-clicking it. Check the browser console for a wrong `MODEL_URL`. |
| Page is slow | Compress the model to under about 5 MB, and use fewer viewpoints on mobile. |
| Text covers the model | Increase that viewpoint's `radius`, or move the text to the other `side`. |
| Section change visible in the text-behind reveal | Increase `COVER_SCALE` so the object fully covers the screen when the section swaps. |
