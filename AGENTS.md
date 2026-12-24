# Spieluhr (music box)

A snow globe on a mechanical music box, as a 3D scene in the browser. Made on Christmas Eve 2026 as a free project by Claude.
Everything is generated from code: no models, images, fonts or sound files.

## Commands

- `npm install`, then `npm run dev`: development at http://localhost:5199
- `npm test`: checks melodies, cylinder pinning and spring mechanism (no browser)
- `npm run build`: writes `Spieluhr.html`, a single file that runs on double-click, and the same page to `docs/` for GitHub Pages (https://maxmr.github.io/Spieluhr/). Rebuild after changes and commit the result.

## Structure

Code, comments and identifiers are in German.

| File | Purpose |
| --- | --- |
| `src/melodien.js` | Notes and chords as text; `setze()` turns them into strikes |
| `src/walze.js` | `KAMM` (all comb teeth), `bestifte()` (notes → pins), `Uhrwerk` (spring, tempo, angle) |
| `src/klang.js` | Sound of a plucked steel tooth, wooden case, room reverb (WebAudio) |
| `src/spieler.js` | Couples mechanism, sound and picture |
| `src/dorf.js` | Everything inside the globe. `gelaende(x, z)` is the only source for ground heights |
| `src/spieldose.js` | Case, cylinder, comb, gears, key, wood and brass materials |
| `src/zimmer.js` | Table, candle, decorations, backdrop, ambient light |
| `src/zauber.js` | Northern lights, chimney smoke, Santa's sleigh |
| `src/deko.js` | Decoration physics (cannon-es): grab, throw, shatter, tidy up, report impact sounds |
| `src/spiegel.js` | Reflection in the table top (real-time view only) |
| `src/schnee.js` | Snowflake physics; `hoehenkarte()` measures once from above where snow settles |
| `src/glas.js` | Glass of the real-time view |
| `src/foto.js` | Photo mode: freezes the scene and path traces it |
| `src/main.js` | Direction: camera, controls, render loop |

## Rules that are easy to break

- **The pins are the music.** Sound, tooth movement and tree lights all depend on the same pin. Never introduce a second timeline.
- **One comb for all songs.** All arrangements are in C major. A new song goes into `LIEDER`; the comb grows automatically but should stay below 30 teeth (tested).
- **Public domain melodies only.**
- **License texts** are written into the `<head>` by `vite.config.js` during the build. Add runtime packages only with a suitable license and as `dependencies`; credit third-party sources in `THIRD-PARTY-NOTICES.txt`.
- **`ohneShadertoy()`** keeps Shadertoy-based code with an unclear license out of the built file. So test photo mode in the built file too, not only with `npm run dev`.
- **Versions are pinned on purpose:** `three` 0.170, `three-gpu-pathtracer` 0.0.23, `three-mesh-bvh` 0.7.8. Newer path tracer versions require WebGPU, which is mostly missing in browsers on Linux.
- **The path tracer only knows Standard/Physical materials and triangles.** `standbild()` in `foto.js` replaces `ShaderMaterial`, `Points` and instances. If you add such objects, rebuild them there.
- It also ignores `MirroredRepeatWrapping`, so bake mirroring into the texture or UVs.
- **Decorations:** every group in `zimmer.stuecke` has its origin at the centre of mass; `formen` is the simplified collision shape. The first piece is always the candle.
- **Gift files** are made from `ROHSEITE`, the page before any change. In `main.js` that line must come before anything that modifies the document. The dedication is stored in the `meta` element `widmung` or in the link (`#fuer=…`, takes precedence). The link text is untrusted input: output it as text only, never as HTML.
- Moving things inside the globe belong in `dorf.beweglich`, otherwise snow settles on them in mid-air.
- `sparsam` (touch devices) turns off the reflection and ambient occlusion.
- Build small parts with `Sammler` (one mesh per material), not as individual meshes.
- Objects with `userData.glas = true` are excluded from ambient occlusion.
- In development mode everything is available under `window.S`; `S.zeichne(n)` renders n frames immediately.

## Git

Small commits in German that say what changes for the viewer. No push without the owner's explicit yes. The local branch `entwurf` holds old versions without license texts and is never pushed. License notices are in English, the README is in German and English.
