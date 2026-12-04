/**
 * GuruRoute — the harmonized model-routing engine (Not Diamond-style).
 * Scores available providers per task type and returns the best route with a
 * full explanation, so every module (chat, humanizer, agents) picks smartly.
 */

export type RouteCandidate = { provider: string; model: string; label: string };
export type RouteRule = { task: string; provider: string; model: string };
export type RouteResult = { provider: string; model: string; reason: string; ranked: { provider: string; model: string; score: number }[] };

export const TASK_TYPES = [
	{ id: "chat", label: "General chat" },
	{ id: "code", label: "Code & technical" },
	{ id: "writing", label: "Writing & editing" },
	{ id: "analysis", label: "Analysis & research" },
	{ id: "humanize", label: "Humanizing text" },
	{ id: "visual", label: "Diagrams & visuals" },
	{ id: "generation", label: "Media generation" }
];

export const DEFAULT_MODELS: Record<string, RouteCandidate[]> = {
	agnes: [
		{ provider: "agnes", model: "agnes-3.0-flash", label: "Agnes 3.0 Flash (deployment)" },
		{ provider: "agnes", model: "agnes-2.5-pro-alpha", label: "Agnes 2.5 Pro Alpha" },
		{ provider: "agnes", model: "agnes-2.5-pro-theta", label: "Agnes 2.5 Pro Theta" }
	],
	openai: [{ provider: "openai", model: "gpt-4o-mini", label: "GPT-4o mini" }],
	anthropic: [{ provider: "anthropic", model: "claude-haiku-4-5", label: "Claude Haiku" }],
	gemini: [{ provider: "gemini", model: "gemini-2.0-flash", label: "Gemini Flash" }],
	openrouter: [{ provider: "openrouter", model: "openrouter/auto", label: "Auto (OpenRouter)" }],
	groq: [{ provider: "groq", model: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Groq)" }],
	deepai: [{ provider: "deepai", model: "default", label: "DeepAI Chat" }],
	custom: [{ provider: "custom", model: "default", label: "Custom endpoint" }]
};

/** Heuristic task detection from message content. */
export function detectTask(text: string): string {
	const t = text.toLowerCase();
	if (/\b(code|function|bug|typescript|python|api|refactor|sql|regex|stack trace|compile)\b/.test(t)) return "code";
	if (/\b(summar|analy|research|compare|evaluate|pros and cons|report)\b/.test(t)) return "analysis";
	if (/\b(rewrite|polish|humanize|essay|draft|tone|proofread|article|blog)\b/.test(t)) return "writing";
	return "chat";
}

/**
 * Route a task to the best available provider.
 * Priority: explicit user rules > task-fit scoring > availability order.
 */
export function route(
	task: string,
	available: { provider: string; label?: string }[],
	rules: RouteRule[] = [],
	fallbackOrder: string[] = ["openai", "anthropic", "gemini", "groq", "openrouter", "deepai", "custom"]
): RouteResult {
	const avail = new Set(available.map((a) => a.provider));
	const rule = rules.find((r) => r.task === task && avail.has(r.provider));
	if (rule) {
		return {
			provider: rule.provider,
			model: rule.model,
			reason: `Your routing rule sends "${task}" tasks to ${rule.provider}.`,
			ranked: [{ provider: rule.provider, model: rule.model, score: 1 }]
		};
	}
	const TASK_FIT: Record<string, string[]> = {
		code: ["anthropic", "openai", "openrouter", "groq", "gemini"],
		analysis: ["openai", "gemini", "anthropic", "openrouter", "groq"],
		writing: ["anthropic", "openai", "openrouter", "gemini", "groq"],
		humanize: ["anthropic", "openai", "openrouter", "gemini", "groq"],
		visual: ["openai", "gemini", "anthropic", "openrouter", "groq"],
		chat: ["openai", "gemini", "anthropic", "groq", "openrouter", "deepai", "custom"],
		generation: ["deepai", "custom"]
	};
	const order = [...(TASK_FIT[task] ?? fallbackOrder), ...fallbackOrder];
	const ranked = order
		.filter((p, i) => avail.has(p) && order.indexOf(p) === i)
		.map((p, i) => ({ provider: p, model: DEFAULT_MODELS[p]?.[0]?.model ?? "default", score: Number((1 - i / Math.max(order.length, 1)).toFixed(3)) }));
	if (ranked.length === 0) {
		// No vault connectors yet: the deployment engine (Agnes AI) is always available.
		return {
			provider: "agnes",
			model: "agnes-3.0-flash",
			reason: "No connectors in the vault yet — using the deployment engine (Agnes 3.0 Flash).",
			ranked: [{ provider: "agnes", model: "agnes-3.0-flash", score: 1 }]
		};
	}
	return {
		provider: ranked[0].provider,
		model: ranked[0].model,
		reason: `GuruRoute picked ${ranked[0].provider} for "${task}" — best fit among your ${avail.size} connected provider${avail.size === 1 ? "" : "s"}.`,
		ranked
	};
}

/* ---------------------------------------------- AI agent model picker ---- */

export type ModelHealth = {
	provider: string;
	model: string;
	ok: number;
	failed: number;
	successRate: number | null;
	avgMs: number | null;
	volume: number;
};

export type AgentPick = RouteResult & { switchedFrom?: string };

/**
 * The AI agent model selector.
 *
 * Picks (and dynamically changes) the model for a task by combining three
 * signals, in this order of weight:
 *   1. Task fit — what the model family is good at (code / writing / …).
 *   2. Performance — recent success rate from live usage telemetry.
 *   3. Capacity & speed — recent average latency; sustained slow models are
 *      demoted until they prove fast again.
 *
 * If the top pick is degrading (below 80% success or slower than 1.5× the
 * fleet median), the agent automatically switches to the next healthy model
 * and explains why. Falls back to GuruRoute's task-fit routing when there is
 * no telemetry yet (fresh workspace).
 */
export function agentPick(
	task: string,
	available: { provider: string; label?: string }[],
	rules: RouteRule[] = [],
	health: ModelHealth[] = []
): AgentPick {
	const base = route(task, available, rules);
	const pool = base.ranked.length > 0 ? base.ranked : [{ provider: base.provider, model: base.model, score: 1 }];
	if (health.length === 0) {
		return { ...base, reason: `🤖 Agent (no telemetry yet): ${base.reason}` };
	}

	const medians = health.filter((h) => h.avgMs).map((h) => h.avgMs as number).sort((a, b) => a - b);
	const medianMs = medians.length > 0 ? medians[Math.floor(medians.length / 2)] : null;

	const scored = pool.map((candidate) => {
		const stats = health.filter((h) => h.provider === candidate.provider);
		if (stats.length === 0) return { ...candidate, score: candidate.score, healthy: true, detail: "no history" };
		const volume = stats.reduce((sum, h) => sum + h.volume, 0);
		const ok = stats.reduce((sum, h) => sum + h.ok, 0);
		const successRate = ok + Math.min(stats.reduce((sum, h) => sum + h.failed, 0), volume) > 0 ? ok / volume : null;
		const latencies = stats.map((h) => h.avgMs).filter((m): m is number => typeof m === "number");
		const avgMs = latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;
		let score = candidate.score;
		const reasons: string[] = [];
		if (successRate !== null) {
			const reliability = successRate >= 0.95 ? 1 : successRate >= 0.8 ? 0.75 : successRate >= 0.5 ? 0.4 : 0.1;
			score *= reliability;
			if (successRate < 0.8) reasons.push(`${Math.round(successRate * 100)}% success`);
		}
		if (avgMs !== null && medianMs) {
			if (avgMs > medianMs * 1.5) {
				score *= 0.7;
				reasons.push(`${avgMs}ms vs ${medianMs}ms fleet median`);
			} else if (avgMs < medianMs * 0.7) {
				score *= 1.1;
				reasons.push(`fast: ${avgMs}ms`);
			}
		}
		const healthy = (successRate === null || successRate >= 0.5) && score > 0.3;
		return { ...candidate, score: Number(score.toFixed(3)), healthy, detail: reasons.join(" · ") };
	});

	scored.sort((a, b) => b.score - a.score);
	const best = scored[0];
	const degraded = !best.healthy || best.detail.includes("% success");
	if (degraded && scored.length > 1) {
		const next = scored.find((s) => s.healthy && s.provider !== best.provider);
		if (next) {
			return {
				provider: next.provider,
				model: next.model,
				reason: `🤖 Agent switched from ${best.provider} (${best.detail || "degrading"}) to ${next.provider} — the healthy top performer${next.detail ? ` (${next.detail})` : ""}.`,
				ranked: scored,
				switchedFrom: best.provider
			};
		}
	}
	return {
		provider: best.provider,
		model: best.model,
		reason: `🤖 Agent picked ${best.provider} for "${task}"${best.detail ? ` — ${best.detail}` : ""}.`,
		ranked: scored
	};
}
