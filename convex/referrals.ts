import { v, ConvexError } from "convex/values";
import { action, internalMutation, mutation, query } from "./_generated/server";
import { authorize, resolveSession } from "./authz";
import { internal } from "./_generated/api";

/**
 * Referral & earnings engine.
 *
 * Every account carries a permanent, non-PII referral code (`CB-XXXXXXXX`,
 * confusable-free alphabet) and an E-WIN ID (`EWIN-XXXX-XXXX`), both derived
 * deterministically from the account id — so they survive device and session
 * changes and never collide with look-alike characters.
 *
 * Downline capture: a signup link carrying `?ref=CB-…` locks the new account
 * to that sponsor forever (first referrer wins). Continuous compensation: 25%
 * of every settled payment is credited to the referrer's wallet, idempotent
 * per receipt id — retries and replays never double-pay, and a referral
 * bookkeeping failure can never fail the member's payment.
 */

// Confusable-free alphabet: no I/L/O, no 0/1 (case-insensitive, safe to read aloud).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function hashId(id: string): bigint {
	// FNV-1a 64-bit over the account id — deterministic, non-reversible.
	let h = 0xcbf29ce484222325n;
	for (let i = 0; i < id.length; i++) {
		h ^= BigInt(id.charCodeAt(i));
		h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
	}
	return h;
}

function fromHash(id: string, length: number, salt: number): string {
	let h = hashId(`${salt}:${id}`);
	let out = "";
	for (let i = 0; i < length; i++) {
		out += ALPHABET[Number(h % BigInt(ALPHABET.length))];
		h = h / BigInt(ALPHABET.length) + (h & 1n ? 0x9e3779b97f4a7c15n : 0n);
	}
	return out;
}

/** Permanent referral code for an account: `CB-XXXXXXXX`. */
export function refCodeFor(userId: string): string {
	return `CB-${fromHash(userId, 8, 1)}`;
}

/** Permanent E-WIN identity: `EWIN-XXXX-XXXX`. */
export function ewinIdFor(userId: string): string {
	return `EWIN-${fromHash(userId, 4, 2)}-${fromHash(userId, 4, 3)}`;
}

export const REF_CODE_RE = /^CB-[A-Z2-9]{8}$/;

const APP_ORIGIN = process.env.APP_URL ?? "https://guruai.ewinproject.org";

/** Derive and persist the identity fields once; never change them afterwards. */
export const ensureIdentityInternal = internalMutation({
	args: { userId: v.id("users") },
	handler: async (ctx, { userId }) => {
		const user = await ctx.db.get(userId);
		if (!user) return null;
		const patch: Record<string, string> = {};
		if (!user.ewinId) patch.ewinId = ewinIdFor(userId);
		if (!user.refCode) patch.refCode = refCodeFor(userId);
		if (!patch.ewinId && !patch.refCode) {
			return { ewinId: user.ewinId, refCode: user.refCode };
		}
		await ctx.db.patch(userId, patch);
		return { ewinId: patch.ewinId ?? user.ewinId, refCode: patch.refCode ?? user.refCode };
	}
});

/** Lock a newly created account to its referrer. First referrer wins. */
export const attachDownlineInternal = internalMutation({
	args: { downlineId: v.id("users"), refCode: v.string() },
	handler: async (ctx, { downlineId, refCode }) => {
		const code = refCode.trim().toUpperCase();
		if (!REF_CODE_RE.test(code)) return { attached: false, reason: "format" };
		const existing = await ctx.db
			.query("referralLinks")
			.withIndex("by_downline", (q) => q.eq("downlineId", downlineId))
			.first();
		if (existing) return { attached: false, reason: "already-linked" };
		const referrer = await ctx.db
			.query("users")
			.withIndex("by_refcode", (q) => q.eq("refCode", code))
			.first();
		if (!referrer || referrer._id === downlineId) return { attached: false, reason: "unknown-code" };
		await ctx.db.insert("referralLinks", {
			code,
			referrerId: referrer._id,
			downlineId,
			createdAt: Date.now()
		});
		return { attached: true, referrerEmail: referrer.email };
	}
});

/** Public lookup for the signup banner: confirm a code exists and name the sponsor. */
export const previewRef = query({
	args: { refCode: v.string() },
	handler: async (ctx, { refCode }) => {
		const code = refCode.trim().toUpperCase();
		if (!REF_CODE_RE.test(code)) return null;
		const referrer = await ctx.db
			.query("users")
			.withIndex("by_refcode", (q) => q.eq("refCode", code))
			.first();
		if (!referrer) return null;
		return { code, name: referrer.name ?? referrer.email.split("@")[0] };
	}
});

/** The signed-in member's identity, wallet, ledger, roster and payouts. */
export const wallet = query({
	args: { token: v.string() },
	handler: async (ctx, { token }) => {
		const caller = await resolveSession(ctx, token);
		if (!caller) return null;
		const user = caller.user;
		const identity = { refCode: user.refCode ?? "", ewinId: user.ewinId ?? "" };
		const links = await ctx.db
			.query("referralLinks")
			.withIndex("by_referrer", (q) => q.eq("referrerId", user._id))
			.collect();
		const ledger = await ctx.db
			.query("referralLedger")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.collect();
		const payouts = await ctx.db
			.query("referralPayouts")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.collect();
		const walletRow = await ctx.db
			.query("referralWallets")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.first();
		const roster = await Promise.all(
			links.sort((a, b) => b.createdAt - a.createdAt).slice(0, 50).map(async (link) => {
				const member = await ctx.db.get(link.downlineId);
				const paid = ledger
					.filter((row) => row.direction === "credit" && row.memo.startsWith(`Referral 25% · ${member?.email ?? ""}`))
					.reduce((sum, row) => sum + row.amountNaira, 0);
				return {
					id: link.downlineId,
					email: member?.email ?? "member",
					name: member?.name ?? member?.email?.split("@")[0] ?? "Member",
					joinedAt: link.createdAt,
					earnedFrom: paid
				};
			})
		);
		return {
			...identity,
			refLink: `${APP_ORIGIN.replace(/\/$/, "")}/login?ref=${identity.refCode}`,
			balanceNaira: walletRow?.balanceNaira ?? 0,
			lifetimeNaira: walletRow?.lifetimeNaira ?? 0,
			downlineCount: links.length,
			ledger: ledger.sort((a, b) => b.createdAt - a.createdAt).slice(0, 25),
			payouts: payouts.sort((a, b) => b.requestedAt - a.requestedAt).slice(0, 10),
			roster
		};
	}
});

/** Move available balance to payout-pending (₦1,000 minimum). */
export const requestPayout = mutation({
	args: { token: v.string(), amountNaira: v.number() },
	handler: async (ctx, { token, amountNaira }) => {
		const caller = await resolveSession(ctx, token);
		if (!caller) throw new ConvexError("Sign in first.");
		const amount = Math.floor(amountNaira);
		if (!Number.isFinite(amount) || amount < 1000) {
			throw new ConvexError("The minimum payout is ₦1,000.");
		}
		const walletRow = await ctx.db
			.query("referralWallets")
			.withIndex("by_user", (q) => q.eq("userId", caller.user._id))
			.first();
		if (!walletRow || walletRow.balanceNaira < amount) {
			throw new ConvexError("Insufficient available balance.");
		}
		const now = Date.now();
		await ctx.db.patch(walletRow._id, {
			balanceNaira: walletRow.balanceNaira - amount,
			updatedAt: now
		});
		await ctx.db.insert("referralLedger", {
			userId: caller.user._id,
			direction: "debit",
			amountNaira: amount,
			memo: "Payout request → E-WIN central wallet",
			createdAt: now
		});
		await ctx.db.insert("referralPayouts", {
			userId: caller.user._id,
			amountNaira: amount,
			status: "pending",
			requestedAt: now
		});
		return { ok: true, balanceNaira: walletRow.balanceNaira - amount };
	}
});

/** Plan list prices in naira, used by the plan-grant payment hook. */
export const PLAN_NAIRA: Record<string, number> = { starter: 0, pro: 25000, enterprise: 75000 };

/**
 * Record a settled payment and pay the continuous 25% referral compensation.
 * Idempotent per receiptId. Safe for members without a sponsor — the receipt
 * is kept and no credit is created. Never fails the caller's payment.
 */
export const recordPaymentInternal = internalMutation({
	args: {
		receiptId: v.string(),
		payerId: v.id("users"),
		amountNaira: v.number(),
		memo: v.optional(v.string())
	},
	handler: async (ctx, { receiptId, payerId, amountNaira, memo }) => {
		const amount = Math.floor(amountNaira);
		if (!Number.isFinite(amount) || amount <= 0) return { ok: true, receiptId, credited: 0, skipped: "non-positive" };
		const dupe = await ctx.db
			.query("paymentReceipts")
			.withIndex("by_receipt", (q) => q.eq("receiptId", receiptId))
			.first();
		if (dupe) return { ok: true, receiptId, credited: 0, alreadyRecorded: true };
		const now = Date.now();
		await ctx.db.insert("paymentReceipts", {
			receiptId,
			payerId,
			amountNaira: amount,
			memo: memo?.slice(0, 200),
			createdAt: now
		});
		try {
			const link = await ctx.db
				.query("referralLinks")
				.withIndex("by_downline", (q) => q.eq("downlineId", payerId))
				.first();
			if (!link) return { ok: true, receiptId, credited: 0, noReferrer: true };
			const referrer = await ctx.db.get(link.referrerId);
			if (!referrer || referrer.status === "suspended") return { ok: true, receiptId, credited: 0, noReferrer: true };
			const credit = Math.floor((amount * 25) / 100);
			if (credit <= 0) return { ok: true, receiptId, credited: 0 };
			const payer = await ctx.db.get(payerId);
			const refWallet = await ctx.db
				.query("referralWallets")
				.withIndex("by_user", (q) => q.eq("userId", referrer._id))
				.first();
			if (refWallet) {
				await ctx.db.patch(refWallet._id, {
					balanceNaira: refWallet.balanceNaira + credit,
					lifetimeNaira: refWallet.lifetimeNaira + credit,
					updatedAt: now
				});
			} else {
				await ctx.db.insert("referralWallets", {
					userId: referrer._id,
					balanceNaira: credit,
					lifetimeNaira: credit,
					updatedAt: now
				});
			}
			await ctx.db.insert("referralLedger", {
				userId: referrer._id,
				direction: "credit",
				amountNaira: credit,
				receiptId,
				memo: `Referral 25% · ${payer?.email ?? "member"} · ₦${amount.toLocaleString()} payment`,
				createdAt: now
			});
			return { ok: true, receiptId, credited: credit, referrer: referrer.email };
		} catch (error) {
			// A referral bookkeeping failure can never fail the member's payment.
			return { ok: true, receiptId, credited: 0, referralError: String(error).slice(0, 120) };
		}
	}
});

/**
 * Public entry for recording a settled payment. Either an admin
 * (subscription.manage) or the paying member themselves may call it - this is
 * the hook future wallet checkout will use. Delegates to the idempotent
 * internal engine.
 */
export const applyPayment = mutation({
	args: {
		token: v.string(),
		receiptId: v.string(),
		payerEmail: v.string(),
		amountNaira: v.number(),
		memo: v.optional(v.string())
	},
	handler: async (ctx, { token, receiptId, payerEmail, amountNaira, memo }) => {
		const caller = await resolveSession(ctx, token);
		if (!caller) throw new ConvexError("Sign in first.");
		const email = payerEmail.trim().toLowerCase();
		const canManage = caller.permissions.includes("subscription.manage");
		if (!canManage && caller.user.email !== email) {
			throw new ConvexError("Only the paying member or an admin can record this payment.");
		}
		const payer = await ctx.db
			.query("users")
			.withIndex("by_email", (q) => q.eq("email", email))
			.first();
		if (!payer) throw new ConvexError(`No account for ${email}.`);
		return await ctx.runMutation(internal.referrals.recordPaymentInternal, {
			receiptId,
			payerId: payer._id,
			amountNaira,
			memo
		});
	}
});

/** Admin view of pending payouts (subscription.manage). */
export const pendingPayouts = query({
	args: { token: v.string() },
	handler: async (ctx, { token }) => {
		await authorize(ctx, token, "subscription.manage");
		const rows = await ctx.db
			.query("referralPayouts")
			.withIndex("by_status", (q) => q.eq("status", "pending"))
			.collect();
		return Promise.all(
			rows
				.sort((a, b) => b.requestedAt - a.requestedAt)
				.slice(0, 50)
				.map(async (row) => {
					const member = await ctx.db.get(row.userId);
					return {
						id: row._id,
						email: member?.email ?? "unknown",
						ewinId: member?.ewinId ?? "",
						amountNaira: row.amountNaira,
						requestedAt: row.requestedAt
					};
				})
		);
	}
});

/** Mark a payout fulfilled to the member's E-WIN central wallet. */
export const settlePayout = mutation({
	args: { token: v.string(), payoutId: v.id("referralPayouts") },
	handler: async (ctx, { token, payoutId }) => {
		const caller = await authorize(ctx, token, "subscription.manage");
		const row = await ctx.db.get(payoutId);
		if (!row) throw new ConvexError("Payout not found.");
		if (row.status === "paid") return { ok: true, alreadyPaid: true };
		await ctx.db.patch(payoutId, { status: "paid", processedAt: Date.now() });
		return { ok: true, amountNaira: row.amountNaira };
	}
});
