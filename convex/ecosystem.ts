import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import { api } from "./_generated/api";

/**
 * Ecosystem neighbours. GuruBot is a separate deployment with its own identity
 * and workspace; Guru AI never proxies its data. This action proves the
 * documented public health surface is live without sharing credentials.
 *
 * GuruBot serves GET /api/health from the application origin (not the Convex
 * site deployment), returning { ok, data: { status, version, service, checks,
 * providers, channels } }.
 */
const GURUBOT_SITE = process.env.GURUBOT_SITE_URL ?? "https://gurubot.ewinproject.org";

type Health = {
	ok?: boolean;
	data?: {
		status?: string;
		version?: string;
		service?: string;
		checks?: Record<string, string>;
		providers?: { configured?: boolean }[];
		channels?: { configured?: boolean }[];
	};
};

export const gurubot = action({
	args: { token: v.string() },
	handler: async (ctx, { token }) => {
		const me = await ctx.runQuery(api.auth.verify, { token });
		if (!me) throw new ConvexError("Sign in again to check the GuruBot connection.");

		const started = Date.now();
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 8000);
		const healthUrl = `${GURUBOT_SITE.replace(/\/$/, "")}/api/health`;
		try {
			const response = await fetch(healthUrl, {
				headers: { Accept: "application/json" },
				signal: controller.signal
			});
			const payload = (await response.json().catch(() => null)) as Health | null;
			const data = payload?.data;
			const providers = data?.providers ?? [];
			const channels = data?.channels ?? [];
			return {
				configured: true,
				reachable: response.ok && payload?.ok === true,
				status: response.status,
				state: data?.status ?? (response.ok ? "unknown" : "unreachable"),
				version: data?.version ?? null,
				service: data?.service ?? null,
				providers: providers.length ? `${providers.filter((p) => p.configured).length}/${providers.length}` : null,
				channels: channels.length ? `${channels.filter((c) => c.configured).length}/${channels.length}` : null,
				latencyMs: Date.now() - started,
				checkedAt: Date.now(),
				site: GURUBOT_SITE,
				healthUrl,
				checks: data?.checks ?? null
			};
		} catch {
			return {
				configured: true,
				reachable: false,
				status: 0,
				state: "unreachable",
				version: null,
				service: null,
				providers: null,
				channels: null,
				latencyMs: Date.now() - started,
				checkedAt: Date.now(),
				site: GURUBOT_SITE,
				healthUrl,
				checks: null
			};
		} finally {
			clearTimeout(timer);
		}
	}
});
