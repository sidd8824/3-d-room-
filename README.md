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
