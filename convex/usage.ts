import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";

/** Usage telemetry powering the dashboard activity feed. */
export const record = internalMutation({
	args: {
		workspaceId: v.id("workspaces"),
		module: v.string(),
		action: v.string(),
		provider: v.optional(v.string()),
		model: v.optional(v.string()),
		ok: v.boolean(),
		ms: v.optional(v.number())
	},
	handler: async (ctx, args) => {
		await ctx.db.insert("usageEvents", { ...args, createdAt: Date.now() });
	}
});

export const recent = query({
	args: { workspaceId: v.id("workspaces"), limit: v.optional(v.number()) },
	handler: async (ctx, { workspaceId, limit }) =>
		await ctx.db
			.query("usageEvents")
			.withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
			.order("desc")
			.take(limit ?? 50)
});

export const counts = query({
	args: { workspaceId: v.id("workspaces") },
	handler: async (ctx, { workspaceId }) => {
		const events = await ctx.db
			.query("usageEvents")
			.withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
			.collect();
		const byModule: Record<string, number> = {};
		let ok = 0;
		let failed = 0;
		for (const e of events) {
			byModule[e.module] = (byModule[e.module] ?? 0) + 1;
			if (e.ok) ok++;
			else failed++;
		}
		return { total: events.length, ok, failed, byModule };
	}
});

/**
 * Per-model performance health for the AI agent model selector.
 * Aggregates recent engine calls into success rate, average latency and
 * volume per provider:model so the agent can weigh capacity and reliability
 * — not just task fit — when choosing where to send work.
 */
export const modelHealth = query({
	args: { workspaceId: v.id("workspaces"), limit: v.optional(v.number()) },
	handler: async (ctx, { workspaceId, limit }) => {
		const events = await ctx.db
			.query("usageEvents")
			.withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
			.order("desc")
			.take(limit ?? 300);
		const byKey: Record<string, { provider: string; model: string; ok: number; failed: number; msTotal: number; msCount: number }> = {};
		for (const e of events) {
			if (!e.provider) continue;
			const key = `${e.provider}|${e.model ?? "default"}`;
			const row = (byKey[key] ??= { provider: e.provider, model: e.model ?? "default", ok: 0, failed: 0, msTotal: 0, msCount: 0 });
			if (e.ok) row.ok++;
			else row.failed++;
			if (typeof e.ms === "number") {
				row.msTotal += e.ms;
				row.msCount++;
			}
		}
		return Object.values(byKey)
			.map((row) => ({
				provider: row.provider,
				model: row.model,
				ok: row.ok,
				failed: row.failed,
				successRate: row.ok + row.failed > 0 ? row.ok / (row.ok + row.failed) : null,
				avgMs: row.msCount > 0 ? Math.round(row.msTotal / row.msCount) : null,
				volume: row.ok + row.failed
			}))
			.sort((a, b) => b.volume - a.volume);
	}
});

export const clearForWorkspace = mutation({
	args: { workspaceId: v.id("workspaces") },
	handler: async (ctx, { workspaceId }) => {
		const events = await ctx.db
			.query("usageEvents")
			.withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
			.collect();
		for (const e of events) await ctx.db.delete(e._id);
	}
});
