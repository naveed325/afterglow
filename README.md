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
- **Best looks**: higher-resolution road reflections, multisampling if supported, FXAA fallback.

The renderer uses half-float scene and bloom targets when WebGL2 supports renderable floating-point color buffers. Devices without that extension use the ordinary 8-bit render path. Day and night share the same track and physics.

### Premium Grand Prix circuit and Kestrel R

The flagship Kestrel R includes a carbon aero kit, titanium exhaust detail
and a revised paint finish. The city circuit adds photo-scanned asphalt
(diffuse, normal and roughness), a photo-based night reflection environment,
glass skywalks, curbs and instanced street scenery. These are cosmetic:
the track coordinates, multiplayer protocol and car performance stay the same.

Assets total under 1 MB and are bundled with the web and Android builds.
The renderer falls back to procedural surfaces and lights if the optional
photos cannot load. See [asset credits](game/assets/CREDITS.md) for sources
and licenses.

### Browser graphics smoke test

After installing dependencies in `app/`, run:

    npx playwright install chromium
    npm run test:graphics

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
- Neutral tunnel lights function in both daytime and night races. Kestrel R has
  contour-fit brake cooling ducts, mesh grille textures, split LED rear lenses,
  revised clearcoat and grooved rubber; ordinary taillights no longer leave laser-like
  trails. Nitro/drift boosts retain short streaks as gameplay feedback.
- Test the actual tunnel framebuffer, ordinary/boost effects, mobile and WebGL1 via
  `cd app && npm run build && npm run test:graphics`. Device-specific frame rate and
  Android APK performance still require a physical-device test.

### Extreme graphics preset

Select **Extreme** from the garage on a capable WebGL 2 GPU with float color
buffer support. High (the former Best looks), Balanced and Smooth remain
available and no Extreme geometry is downloaded unless selected.

- Restored licensed source car geometry (~140K triangles in the body and
  single-wheel assembly pack), baked AO UVs and high-detail wheel parts.
- Half-resolution geometry-aware SSAO with depth-adaptive upsampling,
  local shadow-casting fixture, high-resolution reflection target (up to
  1536×864), MSAA where supported and up to 4096 directional shadow maps.
- Physically based facade/retail maps, coastal stone, street safety detail,
  volumetric-looking exhaust jets, drifting smoke and surface skid ribbons.
- Extreme is optional; older WebGL 1 GPUs fall back to High, an unavailable
  mesh payload falls back to the existing cars, and the existing post-race
  auto-quality reducer drops Extreme directly to High if necessary.

The browser renders the scene, not the Render container. The unchanged
Dockerfile packages the same local web assets; no GPU service is required.
Extreme increases client GPU/VRAM cost. Benchmark on a real device before
expecting a particular FPS. Test: `cd app && npm run test:graphics`.
