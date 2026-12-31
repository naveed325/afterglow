// Builds the playable game into a folder with every library inside it, so nothing loads from another site.
// node build.mjs                      -> ../server/public   (the server serves it: browser play and invite links)
// node build.mjs wss://game.example.com -> www              (for the Android app)
// node build.mjs solo                 -> www              (Android app without online play)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), arg = process.argv[2] ?? '', solo = arg === 'solo', url = solo ? '' : arg;
if (url && !/^wss?:\/\/[\w.:-]+$/.test(url)) throw new Error('Give the server as wss://host, with no path');
const out = path.join(here, url || solo ? 'www' : '../server/public'), nm = path.join(here, 'node_modules'), game = path.join(here, '../game');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'lib'), { recursive: true });
let html = fs.readFileSync(path.join(game, 'index.html'), 'utf8');
html = html.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+\/([\w/.]+\.js)/g, (_, f) => { fs.copyFileSync(path.join(nm, 'three', f), path.join(out, 'lib', path.basename(f))); return 'lib/' + path.basename(f); });
let css = '';
for (const [w, st] of [[500, 'normal'], [700, 'normal'], [800, 'normal']]) { const f = `saira-condensed-latin-${w}-${st}.woff2`, src = path.join(nm, '@fontsource/saira-condensed/files', f); if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(out, 'lib', f)); css += `@font-face{font-family:"Saira Condensed";font-weight:${w};font-style:normal;src:url(lib/${f})}`; } }
html = html.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/, `<style>${css}</style>`);
if (solo) html = html.replace('</head>', '<style>#online{display:none!important}</style></head>');
else html = html.replace('<script src="env.js"></script>', '<script src="env.js"></script>\n<script src="config.js"></script>\n<script src="lib/colyseus.js"></script>\n<script src="net.js"></script>');
fs.copyFileSync(path.join(nm, '@colyseus/sdk/dist/colyseus.js'), path.join(out, 'lib/colyseus.js'));
for (const f of ['env.js', 'vehicles.js', 'premium.js', 'realistic.js', 'extreme.js', 'performance.js', 'powerfx.js', 'carfx.js', 'weather.js', 'showroom.js', 'bodies.js', 'grandprix.js', 'circuit.js', 'alpine.js', 'net.js', 'privacy.html']) fs.copyFileSync(path.join(game, f), path.join(out, f));
fs.cpSync(path.join(game, 'music'), path.join(out, 'music'), { recursive: true });
// Catch catalog typos in CI rather than silently serving the procedural fallback in production.
const vehicleDir=path.join(game,'assets','vehicles');
const vehicleCatalog=JSON.parse(fs.readFileSync(path.join(vehicleDir,'manifest.json'),'utf8'));
if(!Array.isArray(vehicleCatalog)||new Set(vehicleCatalog.map(v=>v.id)).size!==vehicleCatalog.length)throw Error('Invalid vehicle catalog');
for(const v of vehicleCatalog){
 if(!Number.isInteger(v.id)||v.id<0||v.id>3||!v.high||!v.author||!v.license||!/^https:\/\//.test(v.source))throw Error('Missing vehicle ID, asset or attribution');
 for(const f of [v.high,v.low].filter(Boolean)){
  if(!/^[a-z0-9][a-z0-9-]*\.glb$/i.test(f))throw Error('Invalid vehicle file '+f);
  const b=fs.readFileSync(path.join(vehicleDir,f));
  if(b.length<24||b.length>16*1024*1024||b.readUInt32LE(0)!==0x46546c67||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('Invalid vehicle GLB '+f);
 }
}
fs.cpSync(path.join(game, 'assets'), path.join(out, 'assets'), { recursive: true });
fs.writeFileSync(path.join(out, 'config.js'), `window.AFTERGLOW_SERVER=${JSON.stringify(url)};\n`);
fs.writeFileSync(path.join(out, 'index.html'), html);
const left = html.match(/(src|href)="https?:[^"]+/g)?.filter(x => !/khronos|creativecommons|babylonjs/i.test(x)) ?? [];
if (left.length) throw new Error('Still loads from outside: ' + left);
console.log('Built', path.relative(process.cwd(), out));
