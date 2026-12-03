/* Guru AI service worker — offline shell only.
 *
 * Navigations are network-first; the cached shell (or /offline.html) is used only
 * when the device is offline. Build assets are content-hashed and cached at the
 * edge, so the worker deliberately never intercepts them.
 */
const CACHE = "guru-ai-v4";
const SHELL = ["/", "/offline.html", "/manifest.webmanifest", "/icons/icon.svg"];

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener("message", (event) => {
	if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.method !== "GET" || request.mode !== "navigate") return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	event.respondWith(
		fetch(request, { cache: "no-store" })
			.then((response) => {
				if (response.ok && (response.headers.get("content-type") ?? "").includes("text/html")) {
					const copy = response.clone();
					caches.open(CACHE).then((cache) => cache.put("/", copy));
				}
				return response;
			})
			.catch(async () => (await caches.match(request)) || (await caches.match("/")) || (await caches.match("/offline.html")) || Response.error())
	);
});
/* ------------------------------------------------ web push ---- */
self.addEventListener("push", (event) => {
	let payload = { title: "Guru AI", body: "You have a new alert.", href: "/notifications" };
	try {
		if (event.data) payload = { ...payload, ...event.data.json() };
	} catch {
		if (event.data) payload.body = event.data.text();
	}
	event.waitUntil(
		self.registration.showNotification(payload.title, {
			body: payload.body,
			icon: "/icons/icon-192.png",
			badge: "/icons/icon-192.png",
			data: { href: payload.href || "/notifications" },
			vibrate: [80, 40, 80],
			tag: payload.href || "guru"
		})
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const href = event.notification.data?.href || "/notifications";
	event.waitUntil(
		self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
			for (const client of clients) {
				if (client.url.includes(self.location.origin)) {
					client.navigate(href);
					return client.focus();
				}
			}
			return self.clients.openWindow(href);
		})
	);
});
