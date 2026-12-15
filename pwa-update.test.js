const assert=require('node:assert/strict');
const fs=require('node:fs');

const worker=fs.readFileSync('./service-worker.js','utf8');
const activeWorker=fs.readFileSync('./service-worker-v621.js','utf8');
const client=fs.readFileSync('./pwa-update.js','utf8');
const app=fs.readFileSync('./app.js','utf8');
const index=fs.readFileSync('./index.html','utf8');
const fresh=fs.readFileSync('./hotb-fresh.html','utf8');
const manifest=JSON.parse(fs.readFileSync('./manifest.webmanifest','utf8'));

assert.match(worker,/CACHE_PREFIX = 'hotb-app-'/,'HotB caches must have an app-only prefix');
assert.match(worker,/CORE_FILES = \[[^\n]*'\.\/manifest\.webmanifest'[^\n]*'\.\/pwa-update\.js'/,'offline core must include the manifest and PWA updater that select the installed build');
assert.match(worker,/\/\\\/pwa-update\\\.js/,'versioned PWA updater requests must participate in the network-first offline alias strategy');
assert.match(worker,/manifest\\\.webmanifest/,'versioned manifest requests must participate in the network-first offline alias strategy');
assert.match(worker,/name\.startsWith\(CACHE_PREFIX\).*name\s*!==\s*CACHE_NAME/,'activation must remove only obsolete HotB caches');
assert.match(worker,/request\.mode\s*===\s*'navigate'/,'navigations must have an explicit strategy');
assert.match(worker,/fetch\(request,\s*\{\s*cache:\s*'no-store'\s*\}\)/,'online navigations and code must prefer the network');
assert.match(worker,/cache\.match\(new Request\(new URL\(OFFLINE_SHELL,\s*self\.location\.href\)\.href\)\)/,'navigation must retain an offline app-shell fallback using the canonical absolute cache key');
assert.match(worker,/self\.skipWaiting\(\)/,'new workers must activate without remaining stuck waiting');
assert.match(worker,/self\.clients\.claim\(\)/,'new workers must take control of open clients');
assert.doesNotMatch(worker,/\blocalStorage\b|\bindexedDB\b|\bdeleteDatabase\b/,'service-worker executable source must not access or delete application data stores');
assert.match(client,/service-worker-v621\.js/,'the installed app must register the new worker generation');
assert.match(activeWorker,/hotb-app-2026\.12\.15\.60-180-resolution/,'the active worker cache must match the running app build');
assert.match(client,/updateViaCache:\s*'none'/,'the service-worker script must bypass the HTTP cache during update checks');
assert.match(client,/await r\.update\(\)/,'the app must explicitly check for updates');
assert.match(client,/visibilitychange/,'resumed Home Screen apps must check for updates');
assert.match(client,/New HotB version available/,'an in-app update notice must be available');
assert.match(client,/UPDATE NOW/,'the update notice must provide a reload action');
assert.doesNotMatch(client,/version === BUILD_VERSION/,'waiting-worker notice must not suppress itself by comparing the current page version to itself');
assert.match(client,/if\(r\.waiting\)show\('waiting-worker'\)/,'a waiting worker must always surface the update notice');
assert.match(client,/installed-worker/,'a newly installed worker behind a controlled page must surface the update notice');

assert.ok(index.includes('pwa-update.js?v=20261215-60-180-resolution'),'canonical app entry point must load the active PWA updater');
assert.match(index,/caches\.keys\(\)[\s\S]*key\.startsWith\('hotb-app-'\)/,'canonical coach shell must clear only obsolete HotB response caches');
assert.doesNotMatch(index,/getRegistrations\(\)[\s\S]*unregister\(\)/,'canonical coach shell must preserve the active service worker');
assert.match(fresh,/launch=231/,'legacy recovery shell must redirect directly to the current canonical launch');
assert.doesNotMatch(fresh,/launch=136/,'legacy recovery shell must not send installed iPhones through the stale launch route');
assert.equal(manifest.start_url,'./?source=pwa&launch=530','the installed app must open the current canonical launch-530 entry point');
assert.match(index,/manifest\.webmanifest\?v=20260930-pwa531/,'canonical shell must cache-bust the current manifest/icon generation');
assert.doesNotMatch(index,/manifest\.webmanifest\?v=20260921-launch226/,'canonical shell must not keep advertising the stale launch-138 manifest URL');
assert.match(app,/Version:.*HOTB_BUILD_VERSION/,'the Home page must display the running build');

console.log('pwa-update tests passed');
