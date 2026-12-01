const CACHE_VERSION = 'leb-book-pwa-v1';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const OFFLINE_URL = '/offline.html';

// ملفات ثابتة تُخزّن مسبقاً
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  // '/styles.css',
  // '/app.js',
  // '/manifest.json',
  // '/icons/icon-192.png',
  // '/icons/icon-512.png',
];

// ===== install =====
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

// ===== activate =====
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ===== fetch =====
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // تجاهل الطلبات غير GET (POST/PUT للـ Firestore/ImgBB/Cloudinary)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 1) طلبات Firebase / Firestore / APIs → network-only (لحظي)
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('cloudinary.com') ||
    url.hostname.includes('imgbb.com')
  ) {
    return; // اترك المتصفح يتعامل معها طبيعياً
  }

  // 2) طلبات التنقل (صفحات HTML) → network-first مع fallback offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL))
    );
    return;
  }

  // 3) الأصول الثابتة (JS/CSS/صور/خطوط) → cache-first
  if (
    ['style', 'script', 'image', 'font'].includes(request.destination) ||
    PRECACHE_URLS.includes(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (!response || response.status !== 200 || response.type === 'opaque') {
            return response;
          }
          const clone = response.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(request, clone));
          return response;
        }).catch(() => caches.match(OFFLINE_URL));
      })
    );
  }

  // 4) الباقي → مرر للشبكة
});

// ===== استقبال رسالة لتحديث SW فوراً =====
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
