const CACHE_NAME = 'leb-book-v1';
const OFFLINE_URL = '/Leb-Book/offline.html';

// الملفات الأساسية يلي لازم تتخزن عند التثبيت
const PRECACHE_URLS = [
  // الصفحات
  '/Leb-Book/',
  '/Leb-Book/index.html',
  '/Leb-Book/offline.html',
  '/Leb-Book/flashes.html',
  '/Leb-Book/friends.html',
  '/Leb-Book/chat.html',

  // الأنماط
  '/Leb-Book/style.css',
  '/Leb-Book/chatStyle.css',

  // PWA
  '/Leb-Book/manifest.json',
  '/Leb-Book/icon-192.png',
  '/Leb-Book/icon-512.png',
  '/Leb-Book/leb-book.png',

  // أيقونات UI (SVG)
  '/Leb-Book/3-dots.svg',
  '/Leb-Book/Fox-plane-icon.svg',
  '/Leb-Book/LEB.svg',
  '/Leb-Book/chevron-left.svg',
  '/Leb-Book/chevron-right.svg',
  '/Leb-Book/play-vizo.svg',
  '/Leb-Book/trash-FABRICA.svg',
  '/Leb-Book/user.svg',
  '/Leb-Book/video-off.svg',
];

// ============ INSTALL ============
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // استخدم allSettled بدل addAll حتى ما يفشل الكل بسبب ملف ناقص
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(url).catch((err) =>
            console.warn('[SW] فشل تخزين:', url, err)
          )
        )
      )
    ).then(() => self.skipWaiting())
  );
});

// ============ ACTIVATE ============
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// ============ FETCH ============
self.addEventListener('fetch', (event) => {
  const req = event.request;

  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;

        if (req.mode === 'navigate') {
          return caches.match(OFFLINE_URL);
        }

        return new Response('Offline', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain' },
        });
      })
  );
});

// ============ PUSH ============
self.addEventListener('push', (event) => {
  let data = { title: 'Leb-Book', body: 'إشعار جديد' };
  try {
    if (event.data) data = event.data.json();
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/Leb-Book/icon-192.png',
      // badge اختياري — احذف السطر إذا ما عندك badge.png
      badge: '/Leb-Book/icon-192.png',
      data: data.url || '/Leb-Book/',
    })
  );
});

// ============ NOTIFICATION CLICK ============
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data || '/Leb-Book/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes('/Leb-Book/') && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});

// ============ BACKGROUND SYNC ============
self.addEventListener('sync', (event) => {
  if (event.tag === 'test-tag-from-devtools' || event.tag === 'sync-data') {
    event.waitUntil(
      Promise.resolve().then(() => console.log('[SW] Background sync done'))
    );
  }
});

// ============ PERIODIC SYNC ============
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'test-tag-from-devtools' || event.tag === 'periodic-update') {
    event.waitUntil(
      Promise.resolve().then(() => console.log('[SW] Periodic sync done'))
    );
  }
});
