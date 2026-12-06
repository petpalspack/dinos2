const APP_PREFIX = 'DINOS227_';
const VERSION = 'version_001';
const URLS = [
    "/",
    "index.html",
    "script.js",
    "manifest.json",
    "styles.css",
    "favicon.ico",
    "media/512.png",
    "media/main.png",
    "media/mask.png",
    "media/192.png",
    "media/purrsuit-click.mp3",
    "media/purrsuit-correct.mp3",
    "media/purrsuit-start.mp3",
    "media/purrsuit-winner.mp3",
    "media/purrsuit-wrong.mp3"
];

const CACHE_NAME = APP_PREFIX + VERSION;

self.addEventListener('fetch', function(e) {
    console.log('Fetch request : ' + e.request.url);
    e.respondWith(
        caches.match(e.request).then(function(request) {
            if (request) {
                console.log('Responding with cache : ' + e.request.url);
                return request
            } else {
                console.log('File is not cached, fetching : ' + e.request.url);
                return fetch(e.request)
            }
        })
    )
});

self.addEventListener('install', function(e) {
    e.waitUntil(
        (async() => {
            try {
                const cache = await caches.open(CACHE_NAME);
                const results = await cache.addAll(URLS);

            } catch (error) {
                console.error('Failed to install service worker cache:', error);
            }
        })()
    );
});

self.addEventListener('activate', function(e) {
    e.waitUntil(
        caches.keys().then(function(keyList) {
            var cacheWhitelist = keyList.filter(function(key) {
                return key.indexOf(APP_PREFIX)
            })
            cacheWhitelist.push(CACHE_NAME);
            return Promise.all(keyList.map(function(key, i) {
                if (cacheWhitelist.indexOf(key) === -1) {
                    console.log('Deleting cache : ' + keyList[i]);
                    return caches.delete(keyList[i])
                }
            }))
        })
    )
});