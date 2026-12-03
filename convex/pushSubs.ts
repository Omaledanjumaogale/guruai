import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { resolveSession } from "./authz";

/** Per-device push subscription registry (pure runtime: mutations + query). */

export const subscribe = mutation({
	args: {
		token: v.string(),
		endpoint: v.string(),
		p256dh: v.string(),
		auth: v.string(),
		device: v.optional(v.string())
	},
	handler: async (ctx, { token, endpoint, p256dh, auth, device }) => {
		const caller = await resolveSession(ctx, token);
		if (!caller) throw new Error("Sign in first.");
		const existing = await ctx.db
			.query("pushSubscriptions")
			.withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
			.first();
		if (existing) {
			await ctx.db.patch(existing._id, {
				userId: caller.user._id,
				p256dh,
				auth,
				device: device ?? existing.device,
				lastUsedAt: Date.now()
			});
			return { ok: true, id: existing._id, updated: true };
		}
		const id = await ctx.db.insert("pushSubscriptions", {
			userId: caller.user._id,
			endpoint,
			p256dh,
			auth,
			device: device?.slice(0, 120),
			createdAt: Date.now()
		});
		return { ok: true, id };
	}
});

export const unsubscribe = mutation({
	args: { token: v.string(), endpoint: v.string() },
	handler: async (ctx, { token, endpoint }) => {
		const caller = await resolveSession(ctx, token);
		if (!caller) throw new Error("Sign in first.");
		const existing = await ctx.db
			.query("pushSubscriptions")
			.withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
			.first();
		if (existing) await ctx.db.delete(existing._id);
		return { ok: true };
	}
});

/** The signed-in member's devices with push enabled. */
export const myDevices = query({
	args: { token: v.string() },
	handler: async (ctx, { token }) => {
		const caller = await resolveSession(ctx, token);
		if (!caller) return null;
		const rows = await ctx.db
			.query("pushSubscriptions")
			.withIndex("by_user", (q) => q.eq("userId", caller.user._id))
			.collect();
		return rows.map((row) => ({
			id: row._id,
			device: row.device ?? "Device",
			endpointTail: row.endpoint.slice(-18),
			createdAt: row.createdAt
		}));
	}
});

/** Send a test push to the signed-in member's devices. */
export const sendTest = mutation({
	args: { token: v.string() },
	handler: async (ctx, { token }) => {
		const caller = await resolveSession(ctx, token);
		if (!caller) throw new Error("Sign in first.");
		const subs = await ctx.db
			.query("pushSubscriptions")
			.withIndex("by_user", (q) => q.eq("userId", caller.user._id))
			.collect();
		if (subs.length === 0) return { sent: 0, note: "No devices subscribed yet." };
		await ctx.scheduler.runAfter(0, internal.push.deliverPushInternal, {
			userId: caller.user._id,
			title: "Guru AI alerts are live",
			body: `Push works on this device, ${caller.user.name ?? caller.user.email.split("@")[0]}. You will receive alerts here.`,
			href: "/notifications"
		});
		return { sent: subs.length };
	}
});

/* ---- internals used by the Node push engine ---- */

export const listByUserIds = internalMutation({
	args: { userIds: v.array(v.id("users")) },
	handler: async (ctx, { userIds }) => {
		const out = [];
		for (const userId of userIds) {
			const rows = await ctx.db
				.query("pushSubscriptions")
				.withIndex("by_user", (q) => q.eq("userId", userId))
				.collect();
			out.push(...rows);
		}
		return out;
	}
});

export const touchInternal = internalMutation({
	args: { id: v.id("pushSubscriptions") },
	handler: async (ctx, { id }) => {
		await ctx.db.patch(id, { lastUsedAt: Date.now() });
	}
});

export const deleteInternal = internalMutation({
	args: { id: v.id("pushSubscriptions") },
	handler: async (ctx, { id }) => {
		await ctx.db.delete(id);
	}
});
