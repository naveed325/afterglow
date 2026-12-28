// Sets up the generated Android project: landscape, icons, screen stays on, version, signing key.
import fs from 'node:fs';
const main = 'android/app/src/main/';
const edit = (f, fn) => { const a = fs.readFileSync(f, 'utf8'), b = fn(a); if (b !== a) fs.writeFileSync(f, b); };
const need = (s, from, to) => { if (!s.includes(from)) throw new Error('The Android template changed, not found: ' + from); return s.replace(from, to); };
edit(main + 'AndroidManifest.xml', s => s.includes('screenOrientation') ? s : need(s, 'android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"'));
edit(main + 'res/layout/activity_main.xml', s => s.includes('keepScreenOn') ? s : need(s, 'tools:context=".MainActivity"', 'android:keepScreenOn="true"\n    tools:context=".MainActivity"'));
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) for (const [a, b] of [['foreground', 'ic_launcher_foreground'], ['square', 'ic_launcher'], ['round', 'ic_launcher_round']]) fs.copyFileSync(`icons/${d}-${a}.png`, `${main}res/mipmap-${d}/${b}.png`);
edit('android/app/build.gradle', s => {
  if (s.includes('KEYSTORE_FILE')) return s;
  s = need(s, 'versionCode 1\n', 'versionCode((System.getenv("VERSION_CODE") ?: "1").toInteger())\n');
  s = need(s, 'versionName "1.0"', 'versionName(System.getenv("VERSION_NAME") ?: "1.0")');
  return need(s, '    buildTypes {\n        release {\n', `    signingConfigs {
        release {
            if (System.getenv("KEYSTORE_FILE")) {
                storeFile file(System.getenv("KEYSTORE_FILE"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias "afterglow"
                keyPassword System.getenv("KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("KEYSTORE_FILE")) signingConfig = signingConfigs.release
`);
});
console.log('Android project ready');
