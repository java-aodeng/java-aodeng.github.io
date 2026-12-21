// 仅缓存情书页的照片，页面、脚本和音乐仍按原有方式加载。
const photoRoot = new URL('photos/', self.registration.scope).href;
const lifetime = 6 * 60 * 60 * 1000;

self.addEventListener('activate', event => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET' || !request.url.startsWith(photoRoot) ||
        !request.url.endsWith('.webp')) return;
    event.respondWith(loadPhoto(request));
});

async function loadPhoto(request) {
    let cache;
    try {
        cache = await caches.open('pj-photos-v1');
        const saved = await cache.match(request);
        if (saved && Date.now() - Number(saved.headers.get('X-PJ-Cached-At')) < lifetime) {
            return saved;
        }
    } catch {
        return fetch(request);
    }

    const response = await fetch(request);
    if (response.status !== 200 || !response.headers.get('Content-Type')?.startsWith('image/')) {
        return response;
    }

    const headers = new Headers(response.headers);
    headers.set('X-PJ-Cached-At', String(Date.now()));
    try {
        await cache.put(request, new Response(response.clone().body, { headers }));
    } catch {
        // 私密浏览或存储空间不足时，仍将原始照片交给页面。
    }
    return response;
}
