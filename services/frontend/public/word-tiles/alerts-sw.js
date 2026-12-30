// Phones only show a page's notifications through a service worker. This one caches nothing.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(all => {
    const tab = all.find(client => client.url === url);
    return tab ? tab.focus() : self.clients.openWindow(url);
  }));
});
