# Afterglow premium circuit — asset credits

The new circuit scenery and Kestrel R aero details in `premium.js` are original
procedural meshes. The Boreal Underpass and contoured Kestrel R cooling grilles
in `realistic.js` are also original meshes. The underlying Car Concept model retains its existing
CC BY 4.0 attribution (Eric Chadwick, DGG, Khronos glTF sample assets).

The following reference materials are from Poly Haven, licensed CC0 1.0
(https://polyhaven.com/en/license):

- **Asphalt 02**, Rob Tuytel — https://polyhaven.com/a/asphalt_02
  (`asphalt-color.jpg`, `asphalt-normal.jpg`, `asphalt-roughness.jpg`).
  Downloaded 1K diffuse, OpenGL normal, and roughness maps; downsampled to
  512×512 JPEG to limit mobile download and GPU memory size.
- **Vignaioli Night** — https://polyhaven.com/a/vignaioli_night
  (`city-night.hdr`). The 1K Radiance HDRI was box-filtered in linear
  radiance to 512×256 and re-encoded as RGBE for mobile-friendly reflections.

- **Concrete Wall 008**, Charlotte Baglioni (photography), Dario Barresi
  (processing) — https://polyhaven.com/a/concrete_wall_008
  (`concrete-color.jpg`, `concrete-normal.jpg`, `concrete-roughness.jpg`).
  Original 1K maps verified against the Poly Haven API hashes, reduced to
  512×512 JPEGs, with the resized OpenGL normal vectors renormalized.

All textures are included with the application; there are no live dependencies
on Poly Haven during gameplay. No Asphalt/other commercial game assets are used.

## Extreme source car
The optional high-detail geometry is reconstructed from the original
**Car Concept** by Eric Chadwick, Darmstadt Graphics Group GmbH, from
Khronos glTF Sample Assets (CC BY 4.0; based on a CC0 model by Unity Fan).
Source: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept
License: https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/CarConcept/LICENSE.md

`hero-*.bin`, `hero-mesh.json` and `hero-ao.jpg`: restored source geometry,
surface normals, UV2 and non-branded occlusion map; transforms applied and
quantized, parts grouped, the source plate, emblem, over-dense wipers and
trademark/logo textures omitted. A simple original wiper pair and Afterglow
aero kit replace those items. The mesh payload is gzip-compressed and split
into local chunks; it is loaded only on Extreme selection. Reproduce with
`python tools/build-extreme-car.py <CarConcept/glTF directory> game/assets`.
Legacy source/hero geometry is retained as repository history but no longer loaded by the running game. The four original vehicle shapes are independently generated in bodies.js and retained for the legacy cockpit and compatibility tests; their exteriors are hidden. Manufacturer names are descriptive only (no OEM endorsement or OEM CAD mesh). The CC0 environment photograph is reused by env.js. No commercial racing-game asset is included.

The facade and shop textures, coastline props, exhaust jets, skid ribbons
and smoke shaders in `extreme.js` are original procedural graphics.

## Frostpeak alpine village
The mountains, chalets, pines, snowbanks, barriers, signs and cable car in
`alpine.js` are original procedural geometry and canvas textures. Four
reference photos come from the Babylon.js Assets library
(https://github.com/BabylonJS/Assets), licensed CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/), resized and saved as JPEG:
`alpine-rock.jpg` and `alpine-rock-normal.jpg` (rockyGround),
`alpine-planks.jpg` (wood) and `alpine-timber.jpg` (woodAlbedo).

## Music
"Whiteout", "Apex" and "Firstsnow" (`game/music/`) were composed and synthesised
for Afterglow by `tools/make-music.py`. No samples or existing songs are used.

## Pinecrest GP venue
Grandstands, crowd, pit complex, bridges, tyre walls, buildings, vegetation, mountains, sponsor boards and
road wear in `grandprix.js` are original procedural geometry and canvas art; sponsor names are invented.
The mountains and gravel reuse the Babylon.js rock photos listed under Frostpeak (CC BY 4.0).


## Detailed vehicle and photographic showroom

- **BMW M4 Competition M Package**, SRT Perfomance™ (TheRealSRT).
  Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/);
  original listing: https://sketchfab.com/3d-models/bmw-m4-competition-m-package-5c0a2dafb1ad408d9fc9eeef9aee531b.
  The listing was unavailable when preparing this update. The author, original
  source and CC-BY-4.0 license are embedded in the publicly redistributed GLB
  at https://github.com/coopercodes/bmwGLB (also documented in its README).
  Source SHA-256: 913ac951ba2645777c91393b86aed2def2433a807e57e626b203908aa474b8fb.
  Afterglow derivatives: `vehicles/bmw-m4.glb` and `vehicles/bmw-m4-low.glb`,
  normalized to game scale, separated wheel meshes into four groups, removed
  badges and hidden engine geometry, replaced livery with customizable paint,
  refined PBR materials, preserved the authored exterior surface and normals
  in the detailed model (107,886 triangles), selectively simplified small
  details, created a 45,470-triangle AI model, reduced texture resolution,
  and meshopt-compressed both for real-time rendering. Attribution is embedded in both
  GLBs and available in the garage Customise panel. Model is not OEM-supplied
  or officially endorsed; review any brand approvals required for distribution.
- **Studio Small 09**, Sergej Majboroda — https://polyhaven.com/a/studio_small_09,
  CC0 1.0. Downloaded 1K HDR and filtered to 512×256 in linear radiance;
  bundled locally as `studio-small-09.hdr`. Used for real image-based reflections.

## Frostpeak photographic environment
- **Bergen HDRI**, Poly Haven, CC0 1.0: https://polyhaven.com/a/bergen.
  Original 1K HDR verified against the Poly Haven API; downsampled in linear
  radiance using tools/downsample-hdr.py to alpine-sky.hdr (512×256).
  Used for IBL and sun direction; the visible sky is a filtered matching
  procedural atmosphere rather than a low-resolution photographed horizon.
- **Fir Tree 01**, Poly Haven, CC0 1.0: https://polyhaven.com/a/fir_tree_01.
  Twig diffuse/alpha and bark diffuse maps adapted with original snow tint,
  alpha-cut branch atlas and bark material, using tools/build-snow-vegetation.py.
  Local assets: alpine-fir.png and alpine-bark.jpg.
