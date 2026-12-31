# Vehicle asset workflow

The vehicle mesh and the multiplayer/physics car ID are independent. IDs remain
0 BMW M4, 1 Mercedes-AMG C 63, 2 Audi R8, 3 Volkswagen Golf R. This version
includes an adapted CC-BY BMW asset (high and low detail). It does not include
downloaded Mercedes, Audi or VW assets; their unavailable exteriors are hidden.
Eight cars race using the authored BMW until additional approved models are supplied.

## Prepare an asset

1. Obtain a standalone model with permission to use, modify and redistribute it
   in a public browser game. Do not extract assets from another game. Preserve
   author, source, license and modification information. Model licensing is
   separate from any manufacturer brand approvals.
2. In Blender, orient the front to +Z, up to +Y after glTF export. Keep the full
   exterior and tyres. Separate wheels into named groups `wheel_fl`, `wheel_fr`,
   `wheel_rl`, `wheel_rr` (left = negative X, front = positive Z).
   Export PBR metal/roughness materials, normal maps, AO and emissive maps.
   Use paint material names starting with `AG_PAINT` for color/finish changes.
   Set body paint base map to neutral white or remove it for paint customization.
3. Export one **self-contained GLB 2.0**, no external buffers or texture URLs.
   Files should be <=16 MB, no skeletal animation, only triangle meshes, with
   <=4K embedded textures. Meshopt is supported; do not use Draco or KTX2.
   Aim for <=120k triangles and <=90 draw calls for the hero model, <=48k and
   <=70 draw calls for AI. Use 512–1024 textures on a low variant.
4. In the garage open **Customise → Import GLB**. Select the forward axis before
   picking your file. Imports are private session previews, never uploaded to
   the server. Models with suitable wheel groups and within the race budgets can
   be used by the local player; other files are showroom-only. Reset to the
   bundled mesh using Reset model. This is not an asset redistribution feature.
5. For permanent deployment copy the approved high and low GLBs to
   `game/assets/vehicles/`. Edit `manifest.json` with the vehicle ID,
   filenames, yaw (degrees to align front +Z), author, source URL, license,
   licenseUrl, and optional paintMaterials (exact material names).
   Every entry must identify an author and license. Add credit to CREDITS.md.
   The container build copies these assets; no runtime third-party download.
   Re-run `npm --prefix app run build -- solo` and the browser smoke tests.

## Rendering and fallbacks

The loader validates geometry, file length and texture budget, normalizes
car length to fit the existing race scale, and caches shared template geometry.
It uses the fine model for the garage and player, with a lower-detail model
for AI. Distant AI are culled outside the viewing range rather than replaced
with a mismatched silhouette. If the bundled asset fails to load, starting
a race is disabled until a valid model is available. The source's actual wheel
geometry is driven by the game steering and speed; legacy gameplay, collisions,
power-ups and network identities are unchanged. The in-car cockpit uses the
existing simulated dash and original geometry; imported model-specific cockpit
cameras, wheel style swaps and damage deformation are not implemented yet.
Imported paint colors/finish work only for explicitly named paint materials.

## BMW source

Original redistributed source GLB is linked in the asset credits, with embedded
CC BY 4.0 attribution. Afterglow normalized that model and converted the livery
to paint, split the original wheel/rim meshes by axle/side, removed badges and
hidden engine, adjusted surface roughness, preserved the authored paint surface and source normals in the high version,
selectively simplified non-body detail, and meshopt-compressed both variants. Downloaded model is not manufacturer-certified geometry.

The source conversion is reproducible with Node.js: install @gltf-transform/core,
@gltf-transform/extensions, @gltf-transform/functions, meshoptimizer and sharp
in a temporary directory, copy tools/build-bmw.mjs there, and run
`node build-bmw.mjs <original GLB> <output directory>`.
