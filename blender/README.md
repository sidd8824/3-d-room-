# Villa 512 bedroom

Open `blender/Villa-512.blend` from the project root in Blender 4.5 or newer. Its textures and furniture are packed. Use Numpad 0 to see the active camera and F12 to render. Five cameras are in Photography. The room measures 4.5 × 6.1 m, with a 3.25 m ceiling. The adjoining dressing area is a backdrop for the bedroom cameras. The full interactive suite uses the existing web layout.

## Regenerate from the scripts

Run from the repository root using Python 3.11 with bpy 4.5.3 and NumPy. The generator writes to the sibling Onyx-Blender directory. Save manual edits separately first. The bed set comes from the packed scene to preserve the finished bedding. Other furniture uses Walnut-Suite/Models exports when available and the packed scene otherwise. Rendering and baking prefer the generated scene if present. The rug bitmap is included and can optionally be regenerated with Pillow and textiles.py.

```sh
python blender/bedroom.py --save --web
python blender/bake.py
python blender/render.py 3840 20 02 01
python blender/render.py 1920 16 04 03 05
npm run build
```

Set GPU=1 on Metal-capable Macs for the render commands. Arguments are image width, sample count and one or more camera numbers. The baked floor map uses UVs across the entire room and works with each floor finish.

The embedded GLB supplies geometry and UVs. Keep the Section_Finish object naming convention when editing the export. The web viewer binds switchable materials in src/architecture.js and controls the lights in src/suiteScene.js. Cycles refraction and indirect illumination are approximated in the real-time walkthrough.
