const CACHE_NAME = 'leb-book-pwa-v1';

// تثبيت الـ Service Worker وتفعيله فوراً
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

// السيطرة على جميع الصفحات المفتوحة للموقع
self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

// تمرير الطلبات مباشرة للشبكة لضمان تحديث المنشورات والمحادثات لحظياً
self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});
