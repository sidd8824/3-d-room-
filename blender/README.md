# Villa 512 bedroom

Open `blender/Villa-512.blend` from the project root in Blender 4.5 or newer. Its textures and furniture are packed. Use Numpad 0 to see the active camera and F12 to render. Five cameras are in Photography. The room measures 4.5 × 6.1 m, with a 3.25 m ceiling. The adjoining dressing area is a backdrop for the bedroom cameras. The full interactive suite uses the existing web layout.

## Daylight version

Use Python 3.11 with bpy 4.5.3, Pillow and NumPy from the repository root. The packed scene is the source for renders and lighting maps. The render command writes to the sibling Daylight-Suite folder. Set GPU=1 on Metal-capable Macs to enable GPU rendering.

```sh
python blender/render.py 3840 24 02
python blender/bake.py
python blender/daylight_bake.py
npm run build
```

The second and third commands are needed only when the geometry or daylight changes. The browser applies baked indirect daylight to the oak floor, alternate floor finishes, rug, duvet and throw. The floor and rug share a map. The throw and duvet use their own mesh UVs. Direct sunlight, lighting presets and wardrobe movement run in the browser. The baked contribution fades with daylight and stays fixed when wardrobes move.

The packed scene already contains the settled throw. To reproduce the initial simulation, extract the starting scene with `git show 04a1e5e:blender/Villa-512.blend > /tmp/unsettled.blend` and run `python blender/settle.py /tmp/unsettled.blend`. This rewrites src/furniture/runner.json in bed-local millimetres. If you change the simulation, export the updated bed back into Blender before rebaking.

The original bedroom.py generator builds the earlier lighting setup in Onyx-Blender. Keep the Section_Finish names when editing the architectural GLB.

## Material sources

Adapted colour, OpenGL normal and roughness maps from Poly Haven (CC0) include [Cotton Jersey](https://polyhaven.com/a/cotton_jersey), [Poly Wool Herringbone](https://polyhaven.com/a/poly_wool_herringbone), [Black Walnut Veneer 02](https://polyhaven.com/a/black_walnut_veneer_02) and [Wood Floor](https://polyhaven.com/a/wood_floor). The web textures are resized and the textile colours adjusted for the cream and taupe palette.

The interactive wall finishes use adapted [White Plaster 02](https://polyhaven.com/a/white_plaster_02) colour, normal and roughness scans from Poly Haven (CC0). The framed landscape is an original procedural image. The entrance, dressing and spa additions are assembled in Three.js and do not appear in the bedroom-only Blender scene.

The web furniture uses adapted [Rough Linen](https://polyhaven.com/a/rough_linen), [Wool Boucle](https://polyhaven.com/a/wool_boucle) and [Leather White](https://polyhaven.com/a/leather_white) maps from Poly Haven (CC0). Colour maps are neutralized before tinting. The herringbone colour map adds directional variation along the yarn. These changes and the seated camera positions apply to the interactive viewer.
