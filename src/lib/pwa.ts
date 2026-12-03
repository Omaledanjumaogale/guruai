import { writable, get } from "svelte/store";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export const installPrompt = writable<InstallPromptEvent | null>(null);
export const installed = writable(false);
export const online = writable(true);
export const updateReady = writable(false);
export const installDismissed = writable(false);

const DISMISS_KEY = "guru.pwa.dismissed";

/** Wires install, connectivity and update signals exactly once. */
export function initPwa(): void {
	if (typeof window === "undefined" || (window as any).__guruPwa) return;
	(window as any).__guruPwa = true;

	installDismissed.set(localStorage.getItem(DISMISS_KEY) === "1");
	installed.set(window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as any).standalone));
	online.set(navigator.onLine);

	window.addEventListener("beforeinstallprompt", (event) => {
		event.preventDefault();
		installPrompt.set(event as InstallPromptEvent);
	});
	window.addEventListener("appinstalled", () => {
		installed.set(true);
		installPrompt.set(null);
	});
	window.addEventListener("online", () => online.set(true));
	window.addEventListener("offline", () => online.set(false));
}

export function dismissInstall(): void {
	installDismissed.set(true);
	localStorage.setItem(DISMISS_KEY, "1");
}

/** Resolves true when the visitor accepted the native install prompt. */
export async function promptInstall(): Promise<boolean> {
	const event = get(installPrompt);
	if (!event) return false;
	await event.prompt();
	const choice = await event.userChoice;
	if (choice.outcome === "accepted") {
		installPrompt.set(null);
		dismissInstall();
		return true;
	}
	return false;
}

/** Registers the offline shell and surfaces a waiting update without forcing a reload. */
export function initServiceWorker(): void {
	if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
	navigator.serviceWorker
		.register("/sw.js", { updateViaCache: "none" })
		.then((registration) => {
			if (registration.waiting) updateReady.set(true);
			registration.addEventListener("updatefound", () => {
				const worker = registration.installing;
				worker?.addEventListener("statechange", () => {
					if (worker.state === "installed" && navigator.serviceWorker.controller) updateReady.set(true);
				});
			});
		})
		.catch(() => {});
}

export async function applyUpdate(): Promise<void> {
	const registration = await navigator.serviceWorker.getRegistration();
	registration?.waiting?.postMessage("SKIP_WAITING");
	setTimeout(() => window.location.reload(), 400);
}
/* ------------------------------------------------ web push ---- */
export const pushState = writable<"unknown" | "unsupported" | "denied" | "off" | "on">("unknown");
export const pushBusy = writable(false);

/** Reflect the current push situation on this device (idempotent). */
export async function refreshPushState(): Promise<void> {
	if (typeof window === "undefined") return;
	if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
		pushState.set("unsupported");
		return;
	}
	if (Notification.permission === "denied") {
		pushState.set("denied");
		return;
	}
	try {
		const reg = await navigator.serviceWorker.ready;
		const sub = await reg.pushManager.getSubscription();
		pushState.set(sub ? "on" : "off");
	} catch {
		pushState.set("off");
	}
}

/**
 * Ask for permission, subscribe this device and register it with the backend.
 * Works on every device and desktop that supports web push.
 */
export async function enablePush(): Promise<"on" | "denied" | "unsupported" | "error"> {
	pushBusy.set(true);
	try {
		if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
			pushState.set("unsupported");
			return "unsupported";
		}
		const permission = await Notification.requestPermission();
		if (permission !== "granted") {
			pushState.set("denied");
			return "denied";
		}
		const reg = await navigator.serviceWorker.ready;
		const { ax } = await import("./convex");
		const { publicKey } = await ax<{ publicKey: string | null }>("push.vapidPublicKey", {});
		if (!publicKey) return "error";
		const keyBytes = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
		const existing = await reg.pushManager.getSubscription();
		const sub =
			existing ??
			(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes.buffer as ArrayBuffer }));
		const json = sub.toJSON();
		const token = localStorage.getItem("guru.auth.token") ?? "";
		const device = /iPhone|iPad|iPod/.test(navigator.userAgent)
			? "iOS device"
			: /Android/.test(navigator.userAgent)
				? "Android device"
				: /Macintosh/.test(navigator.userAgent)
					? "Mac"
					: "Desktop";
		if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return "error";
		await ax("push.subscribe", { token, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, device });
		pushState.set("on");
		return "on";
	} catch {
		pushState.set("off");
		return "error";
	} finally {
		pushBusy.set(false);
	}
}

/** Unsubscribe this device everywhere (browser + backend). */
export async function disablePush(): Promise<void> {
	pushBusy.set(true);
	try {
		const reg = await navigator.serviceWorker.ready;
		const sub = await reg.pushManager.getSubscription();
		if (sub) {
			const token = localStorage.getItem("guru.auth.token") ?? "";
			const endpoint = sub.endpoint;
			try {
				const { mx } = await import("./convex");
				await mx("push.unsubscribe", { token, endpoint });
			} catch {
				/* backend may be unreachable; still unsubscribe locally */
			}
			await sub.unsubscribe();
		}
		pushState.set("off");
	} finally {
		pushBusy.set(false);
	}
}
