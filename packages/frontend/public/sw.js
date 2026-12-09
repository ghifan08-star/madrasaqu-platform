// The build stamps this file so each release is detected as a service worker update.
const BUILD_ID = '__MADRASAQU_BUILD_ID__';

self.addEventListener('install', () => {
  // Do not cache the application shell: school data always requires the server.
  void BUILD_ID;
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// No fetch handler or Cache Storage: API responses, HTML and credentials stay out of SW caches.
