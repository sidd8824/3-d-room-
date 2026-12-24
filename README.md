# Interactive 3D Master Suite Walkthrough

A standalone WebGL architectural walkthrough built to exact CAD dimensions:
- **Master Bedroom:** `14′-9″ × 20′-0″` (King bed against East wall, North panoramic window, South-West entrance door, open South-East archway to Dressing)
- **Walk-In Dressing (`DRESS`):** `12′-1″ × 8′-3″` (L-shaped illuminated wardrobes along South & East walls, North door to Master Toilet)
- **Master Bathroom (`TOILET`):** `12′-1″ × 11′-0″` (Freestanding bathtub in NW alcove, frameless walk-in rain shower in NE corner, wall-hung WC on West wall, floating marble vanity & backlit mirror in SE corner beside East window)

## Interactive Features
- **3D Dollhouse Cutaway View + 6 Interior Room Views**
- **Live Theme Switcher:** Champagne Luxe · Heritage Ivory · Royal Versailles · Palace Onyx
- **Live False Ceiling Switcher:** Oval Brass & Crystal · Champagne Tray · Versailles Coffered · Starry Recess
- **Click-to-Walk Navigation**, `WASD`/Arrows with wall collision, Interactive CAD Floor Plan Minimap (`M`), Day / Warm Evening lighting, Guided Auto-Tour, PNG Screenshot (`P`), and Fullscreen (`F`).

## Development
```bash
npm install
npm run build
```

The root `index.html` includes all tour assets and opens directly from disk.
For hosting, serve the entire generated `public/` directory over HTTP. Its
`index.html` loads a versioned script, textures and compressed geometry from
`assets/`. Vercel caches these content-hashed files across visits. Keep the
HTML outside the immutable cache rule so new releases can update asset URLs.

## TV and lighting

Open the Wave Dresser view and tap the screen above the mirror to switch
between reflective standby glass and a still landscape. Direct lighting,
mirror reflections and wardrobe shadows remain live. The room uses Cycles
indirect daylight on the ceiling, west and south walls, east timber panels,
floor, rug and bedding. Lighting moods vary the contribution of these maps.

To regenerate the bedroom shell maps, use the Python environment described
in `blender/README.md` and run `python blender/daylight_bake.py --shell`.
The existing bedding and floor baking command remains separate.

## Hosted assets

The hosted build uses Draco geometry and ten KTX2 color textures with mipmaps.
Normal and roughness maps retain their original precision. The codecs ship
with the tour, with no external CDN dependency. The portable HTML uses the
original images and geometry so it can run from disk without worker downloads.

The generated assets in `src/textures/packed` are committed. When changing
the architecture or scanned color maps, regenerate them before rebuilding.

```sh
npm --prefix tools/compress ci --ignore-scripts --omit=optional
npm --prefix tools/compress run encode
npm run build
node tests/build.mjs
```

The encoder uses the packaged Basis Universal executable by default. Set
`BASISU` to an absolute binary path to override it. Keep the resample heights
in `tools/compress/encode.mjs` aligned to four pixels when replacing scans.
