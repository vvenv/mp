/// <reference lib="webworker" />
/* mp service worker — app-shell offline cache via Workbox precache.
 * JS modules / navigations use network-first so a fresh index.html is never paired
 * with a stale hashed chunk after deploy. */
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";

declare let self: ServiceWorkerGlobalScope;

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
self.skipWaiting();
clientsClaim();

const htmlNetworkFirst = new NetworkFirst({
  cacheName: "mp-pages",
  networkTimeoutSeconds: 3,
});

registerRoute(
  new NavigationRoute(htmlNetworkFirst, {
    denylist: [/^\/sw\.js$/, /^\/workbox-/],
  }),
);

registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    (request.destination === "script" ||
      url.pathname.endsWith(".js") ||
      url.pathname.endsWith(".mjs")),
  new NetworkFirst({
    cacheName: "mp-scripts",
    networkTimeoutSeconds: 3,
  }),
);

registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    (request.destination === "style" ||
      request.destination === "image" ||
      request.destination === "font" ||
      url.pathname.endsWith(".webmanifest")),
  new CacheFirst({
    cacheName: "mp-assets",
  }),
);
