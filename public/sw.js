/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Service Worker untuk menangani notifikasi di latar belakang
console.log("Service Worker initialized");

self.addEventListener('install', (event) => {
  console.log('SW installed');
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('SW activated');
  event.waitUntil(clients.claim());
});

self.addEventListener('push', function(event) {
  const data = event.data ? event.data.json() : { title: 'Lansiran EcoGuard', body: 'Terdeteksi kondisi tidak normal!' };
  
  const options = {
    body: data.body,
    icon: '/icon-192x192.png', // Ganti dengan path icon Anda
    badge: '/badge.png',
    vibrate: [500, 110, 500, 110, 450, 110, 200, 110, 170, 40, 450, 110, 200, 110, 170, 40],
    requireInteraction: true,
    data: {
      url: self.location.origin
    },
    actions: [
      { action: 'open', title: 'Buka Aplikasi' },
      { action: 'stop', title: 'Matikan Alarm' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  
  if (event.action === 'stop') {
    // Kita bisa mengirim pesan ke semua client untuk mematikan alarm
    clients.matchAll().then(clientList => {
      clientList.forEach(client => {
        client.postMessage({
          type: 'STOP_ALARM'
        });
      });
    });
  } else if (event.action === 'open' || !event.action) {
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});
