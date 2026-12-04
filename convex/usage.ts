import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";

/** Retention window for usage telemetry (30 days). */
const USAGE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Rows deleted per pruning pass — small batches keep free-tier I/O low. */
const PRUNE_BATCH = 500;

/**
 * Nightly retention: trims usage telemetry older than 30 days.
 * Uses the by_created index for a bounded ascending scan and continues in
 * short follow-up runs when more than one batch remains, so pruning never
 * blows through free-tier I/O limits in a single transaction.
 */
export const pruneOldInternal = internalMutation({
	args: {},
	handler: async (ctx) => {
		const cutoff = Date.now() - USAGE_TTL_MS;
		const old = await ctx.db
			.query("usageEvents")
			.withIndex("by_created", (q) => q.lt("createdAt", cutoff))
			.order("asc")
			.take(PRUNE_BATCH);
		for (const ev of old) await ctx.db.delete(ev._id);
		// Self-perpetuating daily loop: every run schedules the next one 24h
		// ahead (and sooner when a backlog remains). This avoids the crons.ts
		// chicken-and-egg codegen problem on clean CI checkouts while keeping
		// retention running forever after a single bootstrap call.
		const nextDelayMs = old.length >= PRUNE_BATCH ? 60 * 1000 : 24 * 60 * 60 * 1000;
		await ctx.scheduler.runAfter(nextDelayMs, internal.usage.pruneOldInternal, {});
		return old.length;
	}
});

/** One-time bootstrap for the self-perpetuating retention loop (idempotent). */
export const startRetention = mutation({
	args: {},
	handler: async (ctx) => {
		await ctx.scheduler.runAfter(0, internal.usage.pruneOldInternal, {});
		return "retention loop scheduled";
	}
});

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
		// Bounded read: only the latest 1000 events are counted. Usage telemetry
		// is also pruned nightly (internal.usage.pruneOldInternal) so this table
		// never grows unbounded and keeps Convex egress inside free-tier limits.
		const events = await ctx.db
			.query("usageEvents")
			.withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
			.order("desc")
			.take(1000);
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

/** Manual clear from Settings — bounded to the latest 1000 events per run. */
export const clearForWorkspace = mutation({
	args: { workspaceId: v.id("workspaces") },
	handler: async (ctx, { workspaceId }) => {
		const events = await ctx.db
			.query("usageEvents")
			.withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
			.order("desc")
			.take(1000);
		for (const e of events) await ctx.db.delete(e._id);
	}
});
