"use node";

import { v } from "convex/values";
import { action, internalAction } from "./_generated/server";
import * as webpush from "web-push";

/**
 * Web-push delivery engine (Node.js runtime). Browser subscriptions are
 * stored by `pushSubs`; this module holds the VAPID-signed delivery. Every
 * notification event schedules a delivery so push can never block or fail
 * the calling mutation.
 */

function vapidConfig() {
	const publicKey = process.env.VAPID_PUBLIC_KEY ?? "";
	const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
	if (!publicKey || !privateKey) return null;
	webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:support@ewinproject.org", publicKey, privateKey);
	return { publicKey, privateKey };
}

/** The public VAPID key the browser needs to subscribe. */
export const vapidPublicKey = action({
	args: {},
	handler: async () => {
		const config = vapidConfig();
		return { publicKey: config?.publicKey ?? null };
	}
});

/**
 * Deliver a push to every device of one member. Scheduled with a 0ms delay
 * from notify paths; a failure here must never affect the caller.
 */
export const deliverPushInternal = internalAction({
	args: { userId: v.id("users"), title: v.string(), body: v.string(), href: v.optional(v.string()) },
	handler: async (ctx, { userId, title, body, href }) => {
		const config = vapidConfig();
		if (!config) return { sent: 0, skipped: "vapid-not-configured" };
		const subs = await ctx.runQuery(internal.pushSubs.listByUserIds, { userIds: [userId] });
		let sent = 0;
		for (const sub of subs) {
			try {
				await webpush.sendNotification(
					{ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
					JSON.stringify({ title, body, href: href ?? "/", ts: Date.now() }),
					{ TTL: 3600 }
				);
				sent++;
				await ctx.runMutation(internal.pushSubs.touchInternal, { id: sub._id });
			} catch (error: any) {
				if (error?.statusCode === 404 || error?.statusCode === 410) {
					// Endpoint is gone (uninstalled / expired) — prune it.
					await ctx.runMutation(internal.pushSubs.deleteInternal, { id: sub._id });
				}
			}
		}
		return { sent };
	}
});
