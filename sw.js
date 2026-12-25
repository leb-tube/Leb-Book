const CACHE_NAME = 'leb-book-v1';
const OFFLINE_URL = '/Leb-Book/offline.html';

// الملفات الأساسية يلي لازم تتخزن عند التثبيت
const PRECACHE_URLS = [
  '/Leb-Book/',
  '/Leb-Book/index.html',
  '/Leb-Book/offline.html',
  // ضيف هون ملفات CSS/JS/الصور تبعك
  // '/Leb-Book/style.css',
  // '/Leb-Book/app.js',
];

// ============ INSTALL ============
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()) // فعّل الـ SW الجديد فوراً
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
            .map((key) => caches.delete(key)) // احذف الكاشات القديمة
        )
      )
      .then(() => self.clients.claim()) // سيطر على الصفحات المفتوحة فوراً
  );
});

// ============ FETCH ============
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // 1) تعامل مع GET فقط (Cache API ما بيخزّن POST/PUT)
  if (req.method !== 'GET') return;

  // 2) تجاهل الطلبات الخارجية (cross-origin) إلا إذا بدك تخزنها
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 3) Network-first مع fallback للكاش
  event.respondWith(
    fetch(req)
      .then((res) => {
        // إذا الرد سليم، خزّنه بالكاش (copy لأن الـ body يُستهلك مرة واحدة)
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        // فشلت الشبكة → دوّر بالكاش
        const cached = await caches.match(req);
        if (cached) return cached;

        // إذا طلب صفحة HTML → رجّع صفحة offline
        if (req.mode === 'navigate') {
          return caches.match(OFFLINE_URL);
        }

        // وإلا رجّع رد فاضي بدل ما يرمي error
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
      icon: '/Leb-Book/icon-192.png', // عدّل المسار حسب مشروعك
      badge: '/Leb-Book/badge.png',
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
      // ضيف هون منطق المزامنة تبعك (مثلاً إرسال بيانات معلّقة)
      Promise.resolve().then(() => console.log('[SW] Background sync done'))
    );
  }
});

// ============ PERIODIC SYNC ============
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'test-tag-from-devtools' || event.tag === 'periodic-update') {
    event.waitUntil(
      // ضيف هون منطق التحديث الدوري
      Promise.resolve().then(() => console.log('[SW] Periodic sync done'))
    );
  }
});
