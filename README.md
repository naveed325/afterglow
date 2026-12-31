# Afterglow online

- `server/` Colyseus server: private rooms with codes, Quick match, checks on impossible moves
- `game/` the game itself, plus `net.js`, which connects it to the server
- `app/` builds the browser version and the Android app
- `k8s/` base, dev and prod for Kubernetes

## 1. Try it on two phones (same Wi-Fi)

    docker compose up --build

Open `http://<your computer's IP>:2567` on both phones. Tap **Online**, then **Create room** on one, and enter the code on the other.

Without Docker (Node 22 or newer):

    cd app && npm ci && npm run web
    cd ../server && npm ci && npm test && npm start

For friends elsewhere, `tailscale funnel 2567` gives a temporary public https address, if Funnel is enabled for your tailnet.

### Graphics profiles

- **Smooth**: no planar reflection pass, FXAA, reduced pixel ratio for mobile.
- **Balanced**: periodically updated lower-resolution road reflections and FXAA.
- **High**: improved reflective materials and FXAA during races; optional multisampling in the garage.
- **Extreme**: detailed original car geometry, contact shading, and enhanced city materials. All profiles adapt their race rendering budget to the device.

The renderer uses half-float scene and bloom targets when WebGL2 supports renderable floating-point color buffers. Devices without that extension use the ordinary 8-bit render path. Pinecrest GP, Frostpeak, Coastal Day and Neon Night share the same track layout and physics. Select the scenery in the garage; Pinecrest is the default for new installations.

### Pinecrest GP and racing combat

Pinecrest GP is an original open-air circuit environment with textured dry
asphalt, rubber deposits, red/ivory raised kerbs, gravel shoulders, contoured
grass terrain, wooded hills, catch fencing, pit buildings and grandstands.
The previous Coastal Day and Neon Night environments remain selectable.
Pinecrest skips the wet-road reflection pass and culls distant tree batches
as the adaptive budget falls. The terrain changes are visual: race layout,
manual steering, car performance and track-space coordinates stay the same.

All six power-ups have original larger glowing pickup glyphs, ground markers
and distinct effects. Select a collected power with **1–3**; press **Q** or
tap **AIM FRONT / AIM REAR** to change the bolt's direction. The bolt seeks the
closest rival in the selected direction (if in range), while shock emits an
expanding pulse and mine drops behind the car. Nitro, shield and repair have
distinct activation bursts. A lock marker and acquisition/activation messages
clarify combat. The online event row remains six numeric fields; all clients
should update together for rear bolt support.

### German performance lineup and premium city circuit

The visible racing fleet currently uses the authored BMW M4 model (including
the eight-car one-make AI grid). Mercedes-AMG C 63, Audi R8 and Volkswagen
Golf R remain reserved gameplay IDs 1–3, but their old procedural exteriors
are not shown. They can return when approved GLB assets are available.
Physics, saved paint slots and multiplayer IDs remain compatible.

The city circuit adds photo-scanned asphalt
(diffuse, normal and roughness), a photo-based night reflection environment,
glass skywalks, curbs and instanced street scenery. These are cosmetic:
the track coordinates, multiplayer protocol and car performance stay the same.

The assets are bundled with the web and Android builds.
The renderer falls back to procedural surfaces and lights if the optional
photos cannot load. See [asset credits](game/assets/CREDITS.md) for sources
and licenses.

### Browser graphics smoke test

After installing dependencies in `app/`, run:

    npx playwright install chromium
    npm run test:graphics
    npm run test:circuit       # new environment and all six powers
    npm run test:lineup        # new four-car geometry and real browser race

This checks the desktop quality modes, both lighting presets, race startup, player camera framing, mobile rotation and touch controls, and the WebGL1 fallback. Set `AFTERGLOW_CHROMIUM=/path/to/chromium` to use an existing browser. Set `AFTERGLOW_SOFTWARE_GL=1` for software WebGL in a headless worker; this validates correctness, not device FPS.

## 2. Put it online from GitHub, with https

    git init -b main
    git add .
    git commit -m "Afterglow online"
    git remote add origin https://github.com/<you>/afterglow.git   # an empty repository you created
    git push -u origin main

On render.com: New > Blueprint > pick the repository > Apply. It reads `render.yaml`, builds the Dockerfile and gives you an https address for both the game and the server. Every push to `main` deploys again.

GitHub Pages alone cannot run the server, so online rooms would not work there.

## 3. Kubernetes

    TAG=afterglow-$(date +%Y%m%d-%H%M)
    docker build -t harbor.mgm.localhost:8088/afterglow/server:$TAG .
    docker push harbor.mgm.localhost:8088/afterglow/server:$TAG
    # put the tag in k8s/dev/kustomization.yaml, then
    kubectl apply -k k8s/dev

- Set your own host name in `k8s/dev` and `k8s/prod`. Create the `dev` and `prod` namespaces and an image pull secret if Harbor needs one.
- The Android app needs a public `wss://` address, so give the prod Ingress a TLS certificate (for example with cert-manager).
- If a proxy sits in front, allow WebSockets and idle times over 60 seconds.
- On a new release, the old pod takes no new rooms and stops once its races finish (4 minutes at most).
- Metrics are on port 9100, not on the public address: `afterglow_rooms`, `afterglow_players`, `afterglow_races_total`, `afterglow_rejected_moves_total`.

## 4. Android app

**On GitHub, no Android Studio needed:** open the repository's **Actions** tab > **Android app** > **Run workflow**. When it is done, download the result at the bottom of the run page. It holds a test `.apk` and, once the key below is set, a signed `.aab` for the Play Store.

The signing key (once, on a computer with Java):

    keytool -genkeypair -v -keystore afterglow.jks -alias afterglow -keyalg RSA -keysize 2048 -validity 10000
    base64 -w0 afterglow.jks        # macOS: base64 -i afterglow.jks

In the repository: Settings > Secrets and variables > Actions > New repository secret. Add `KEYSTORE_BASE64` (the long text) and `KEYSTORE_PASSWORD`. Back up `afterglow.jks`, and never commit it.

`appId` in `app/capacitor.config.json` is `com.naveedmulla.afterglow`. Change it before the first Play Store upload if you want another; after that it is permanent.

**On a computer** (Node 24 or newer, JDK 21 and Android Studio):

    cd app && npm ci
    npm run build -- wss://game.yourdomain.com    # or: npm run build -- solo
    npm run android:add      # first time only
    npm run android:sync     # after every build
    npm run android:open

`store/` holds the icon, banner and screenshots for the Play Store listing.

Invite links open the browser version at your server's address with the room code filled in.

## More players

Start with one pod and watch CPU. For several pods, Colyseus needs a shared Redis presence and driver, and a `publicAddress` per pod so that players reach the pod that holds their room. Raising `replicas` alone breaks joining by code.

## What the server checks

It drops impossible speeds, teleports, early or changed finish times, power-ups fired for another player, and bot moves from anyone but the player who runs the bots. Steering, hits and health are still worked out on each phone, so a skilled cheat can, for example, ignore damage. Do not attach prizes or rankings to results without moving the race simulation to the server.

## Credits (keep these in the app)

Car: "Car Concept" by Eric Chadwick, Darmstadt Graphics Group GmbH, CC BY 4.0, from the Khronos glTF Sample Assets. Modified: logos, plate and textures removed, parts merged and simplified.
Reflection photo: CC0, from @pmndrs/assets. Font: Saira Condensed, SIL Open Font License. three.js and Colyseus: MIT.

### Boreal Underpass visual overhaul

- Original, track-aligned concrete shell and tiled service walkways, metal guardrails,
  emergency signs and cabinets, overhead light housings, expansion joints and jet fans.
  All new geometry is cosmetic and follows the existing course; no change to race rules.
- Local concrete color / normal / roughness maps (CC0, see game/assets/CREDITS.md),
  with a procedural fallback and instance-batched fixtures for WebGL/mobile.
- Neutral tunnel lights function in both daytime and night races. The German lineup has
  individual grille and rear-light signatures, revised clearcoat and grooved rubber;
  ordinary taillights no longer leave laser-like
  trails. Nitro/drift boosts retain short streaks as gameplay feedback.
- Test the actual tunnel framebuffer, ordinary/boost effects, mobile and WebGL1 via
  `cd app && npm run build && npm run test:graphics`. Device-specific frame rate and
  Android APK performance still require a physical-device test.

### Extreme graphics and adaptive race rendering

Select **Extreme** from the garage on a capable WebGL 2 GPU with float color
buffer support. High, Balanced and Smooth remain available; all four original models use the same efficient geometry pipeline. The obsolete
source car is no longer loaded at runtime; Extreme retains PBR city materials and
contact shading.

The browser, not the Render container, renders the scene. A high-quality preset
does not guarantee 60 FPS: client GPU, resolution, driver and browser matter.
During countdown and races, the frame-time governor monitors sustained frame
intervals and adjusts the rendering budget in bounded steps with recovery
hysteresis. It never changes the chosen preset, car physics, AI, steering,
power-up duration, network messages or course. It progressively reduces render
resolution, bloom resolution, reflection refresh and shadow cost, then disables
the expensive optional screen-space effects if necessary. After sustained
headroom, detail returns gradually. The HUD shows when adaptive rendering is
active. The garage retains more detail for inspection.

- Screen-space occlusion reads the main scene's separate depth texture rather
  than rendering a second copy of all geometry. Eight rotated samples at reduced
  resolution plus depth-aware upsampling retain contact detail. Extreme and
  race profiles use FXAA to avoid multisample resolve and extra color copies.
- Planar reflection updates at a limited cadence (starting at one in three race
  frames in Extreme), with a target up to 800x450 in races. Day shadows refresh
  at a limited cadence; the garage can use the additional shadow-casting spot.
- Static instanced props are spatially batched and distant groups are culled.
  Shader warm-up no longer forces an entire scene draw and CPU/GPU readback.
- The six original power-ups have distinct 3D pickups, color-coded icon labels,
  energy contact bursts, tapered homing bolts, metallic mines, expanding shock
  waves and a hex-grid shield. Nitro uses dimensional exhaust on the player's
  High/Extreme car. Effects share geometry and materials, with a fixed burst pool
  and no added real-time lights; power-up mechanics are unchanged.

Tests:
`cd app && npm run test:graphics` runs the existing visual checks.
`npm run test:adaptive` adds deterministic governor tests plus a browser check
for all six power-ups, depth occlusion, reflection cadence, spatial batching
and budget reduction/recovery. Both browser tests accept
`AFTERGLOW_CHROMIUM=/path/to/chromium` and `AFTERGLOW_SOFTWARE_GL=1`.
A software renderer checks correctness and workload changes, not physical
device FPS. No extra Render GPU deployment or server setting is required.


### Detailed GLB vehicles
Afterglow now supports local, authored GLB 2.0 vehicles for the garage and race.
BMW M4 has separate high and low meshes (108k/45k triangles) with retained
exterior surface normals, animated wheel groups, PBR paint and a photographic
studio HDR. The Mercedes, Audi and VW slots await approved asset replacements.
Frostpeak uses photographic HDR lighting and a matching filtered atmosphere, photo-textured alpha-cut fir branches,
snow/rock terrain shading and restrained snow dust. Combat effects use
three-dimensional energy geometry and bounded particle pools.
See [vehicle asset workflow](docs/vehicle-assets.md) for preparing/importing the
remaining cars, runtime limits, fallbacks and attribution requirements.
