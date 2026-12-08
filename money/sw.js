/* 도장깨기 앱(홈 화면에 추가) + 알림 받기
   화면 파일은 따로 저장해 두지 않아요 (항상 최신 화면을 받아요) */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

/* 서버가 보낸 알림 띄우기 */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || '도장깨기', {
    body: d.body || '',
    icon: './app-icon-192.png',
    badge: './app-icon-192.png',
    tag: d.tag || 'stamp',
    data: { url: d.url || './home.html' },
  }));
});

/* 알림을 누르면 앱 열기 (이미 열려 있으면 그 창으로) */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || './home.html', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) if ('focus' in list[i]) { list[i].navigate(url); return list[i].focus(); }
    return self.clients.openWindow(url);
  }));
});
