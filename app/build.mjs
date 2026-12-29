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
for (const f of ['env.js', 'premium.js', 'realistic.js', 'extreme.js', 'performance.js', 'powerfx.js', 'carfx.js', 'weather.js', 'showroom.js', 'bodies.js', 'grandprix.js', 'circuit.js', 'alpine.js', 'net.js', 'privacy.html']) fs.copyFileSync(path.join(game, f), path.join(out, f));
fs.cpSync(path.join(game, 'music'), path.join(out, 'music'), { recursive: true });
fs.cpSync(path.join(game, 'assets'), path.join(out, 'assets'), { recursive: true });
fs.writeFileSync(path.join(out, 'config.js'), `window.AFTERGLOW_SERVER=${JSON.stringify(url)};\n`);
fs.writeFileSync(path.join(out, 'index.html'), html);
const left = html.match(/(src|href)="https?:[^"]+/g)?.filter(x => !/khronos|creativecommons|babylonjs/i.test(x)) ?? [];
if (left.length) throw new Error('Still loads from outside: ' + left);
console.log('Built', path.relative(process.cwd(), out));
