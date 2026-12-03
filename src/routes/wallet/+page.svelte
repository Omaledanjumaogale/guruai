<script lang="ts">
	import PageHeader from "$lib/components/PageHeader.svelte";
	import { gq, mx } from "$lib/convex";
	import { session } from "$lib/auth";
	import { toastOk, toastErr } from "$lib/stores";

	const S_wallet = $derived($session ? gq<any>("referrals.wallet", { token: $session }) : null);
	const wallet = $derived(S_wallet ? $S_wallet : null);

	let payoutAmount = $state(1000);
	let busy = $state("");
	let copied = $state("");

	const naira = (n: number) => `₦${(n ?? 0).toLocaleString("en-NG")}`;

	function copy(text: string, key: string) {
		navigator.clipboard?.writeText(text).then(
			() => {
				copied = key;
				toastOk("Copied to clipboard");
				setTimeout(() => (copied = ""), 1800);
			},
			() => toastErr("Copy failed")
		);
	}

	async function share() {
		const link = wallet?.refLink;
		if (!link) return;
		const text = `Join me on Guru AI — use my referral link and we both win in the E-WIN ecosystem: ${link}`;
		if (navigator.share) {
			try {
				await navigator.share({ title: "Guru AI referral", text, url: link });
			} catch {
				/* user dismissed the share sheet */
			}
		} else {
			copy(link, "link");
		}
	}

	async function requestPayout() {
		if (!$session || busy) return;
		busy = "payout";
		try {
			const res = await mx<{ balanceNaira: number }>("referrals.requestPayout", {
				token: $session,
				amountNaira: payoutAmount
			});
			toastOk(`Payout request recorded — ₦${payoutAmount.toLocaleString()} is pending fulfilment.`);
			payoutAmount = 1000;
		} catch (error) {
			toastErr(error);
		} finally {
			busy = "";
		}
	}

	const steps = [
		{ n: 1, title: "Share your link", body: "Every account gets a permanent CB- referral code and E-WIN ID. Share your link anywhere." },
		{ n: 2, title: "They join through it", body: "The signup page carries the code and locks you in as the permanent sponsor — first link wins." },
		{ n: 3, title: "You earn 25% forever", body: "Every successful payment your downline makes credits 25% to your wallet automatically — renewals included." }
	];
</script>

<PageHeader title="Earnings wallet" blurb="Your referral earnings, powered by the 25% continuous compensation across the E-WIN ecosystem." />

{#if !$session}
	<div class="guru-card p-6 text-center">
		<p class="text-sm text-[var(--ink-soft)]">Sign in to open your earnings wallet.</p>
		<a class="guru-btn guru-btn-primary mt-4" href="/login">Sign in</a>
	</div>
{:else if !wallet}
	<div class="grid gap-4 md:grid-cols-3">{#each Array(3) as _, i (i)}<div class="guru-card p-5"><div class="guru-skeleton h-24 w-full"></div></div>{/each}</div>
{:else}
	<!-- Balance hero -->
	<section class="rounded-2xl border border-[var(--green)]/35 bg-gradient-to-br from-[var(--green-soft)] via-[var(--surface)] to-[var(--surface-2)] p-5 sm:p-7">
		<p class="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Available balance</p>
		<p class="mt-1 text-3xl font-extrabold tracking-tight text-[var(--ink)] sm:text-4xl">{naira(wallet.balanceNaira)}</p>
		<p class="mt-1 text-xs text-[var(--ink-soft)]">Lifetime earnings {naira(wallet.lifetimeNaira)} · {wallet.downlineCount} downline member{wallet.downlineCount === 1 ? "" : "s"}</p>
		<div class="mt-4 flex flex-wrap gap-2">
			<button class="guru-btn guru-btn-mint" onclick={requestPayout} disabled={busy === "payout" || wallet.balanceNaira < 1000}>
				{busy === "payout" ? "Requesting…" : "Pay out to E-WIN wallet"}
			</button>
			<button class="guru-btn guru-btn-ghost" onclick={share}>Share link</button>
		</div>
		{#if wallet.balanceNaira < 1000}
			<p class="mt-3 text-[11px] text-[var(--muted)]">Minimum payout is ₦1,000 — earnings land automatically as your downline pays.</p>
		{/if}
	</section>

	<!-- Identity cards -->
	<section class="mt-4 grid gap-4 md:grid-cols-2">
		<div class="guru-card p-5">
			<h2 class="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Your E-WIN ID</h2>
			<div class="mt-2 flex items-center justify-between gap-2">
				<code class="rounded-md bg-[var(--surface-2)] px-2 py-1 font-mono text-sm text-[var(--ink)]">{wallet.ewinId || "EWIN-····-····"}</code>
				{#if wallet.ewinId}
					<button class="guru-btn guru-btn-ghost !px-2.5 !py-1 !text-[11px]" onclick={() => copy(wallet.ewinId, "ewin")}>{copied === "ewin" ? "Copied ✓" : "Copy"}</button>
				{/if}
			</div>
			<p class="mt-2 text-[11px] text-[var(--muted)]">Permanent, non-changing, and links this account to the central E-WIN platform.</p>
		</div>
		<div class="guru-card p-5">
			<h2 class="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Referral code & link</h2>
			<div class="mt-2 flex flex-wrap items-center gap-2">
				<code class="rounded-md bg-[var(--surface-2)] px-2 py-1 font-mono text-sm text-[var(--ink)]">{wallet.refCode || "CB-·······"}</code>
				{#if wallet.refLink}
					<button class="guru-btn guru-btn-ghost !px-2.5 !py-1 !text-[11px]" onclick={() => copy(wallet.refLink, "link")}>{copied === "link" ? "Copied ✓" : "Copy link"}</button>
					<button class="guru-btn guru-btn-ghost !px-2.5 !py-1 !text-[11px]" onclick={share}>Share</button>
				{/if}
			</div>
			<p class="mt-2 break-all text-[11px] text-[var(--muted)]">{wallet.refLink}</p>
		</div>
	</section>

	<!-- How it works -->
	<section class="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-4">
		<p class="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">How the 25% compensation works</p>
		<ol class="mt-3 grid gap-3 sm:grid-cols-3">
			{#each steps as step (step.n)}
				<li class="flex gap-2.5">
					<span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--green-soft)] text-[11px] font-extrabold text-[var(--green)]">{step.n}</span>
					<div><p class="text-[12.5px] font-semibold text-[var(--ink)]">{step.title}</p><p class="mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]">{step.body}</p></div>
				</li>
			{/each}
		</ol>
	</section>

	<!-- Activity feed -->
	<section class="mt-4 grid gap-4 lg:grid-cols-2">
		<div class="guru-card p-5">
			<h2 class="text-sm font-semibold text-[var(--ink)]">Wallet activity</h2>
			{#if wallet.ledger.length === 0}
				<p class="mt-3 text-xs text-[var(--muted)]">No movement yet. Credits appear here the moment a downline payment settles.</p>
			{:else}
				<ul class="mt-3 divide-y divide-[var(--line)]">
					{#each wallet.ledger as row (row.createdAt)}
						<li class="flex items-center justify-between gap-3 py-2 text-xs">
							<div class="min-w-0">
								<p class="truncate font-medium text-[var(--ink)]">{row.memo}</p>
								<p class="text-[10.5px] text-[var(--muted)]">{new Date(row.createdAt).toLocaleString()}</p>
							</div>
							<span class="shrink-0 font-bold {row.direction === "credit" ? "text-[var(--green)]" : "text-[var(--warning, #d97706)]"}">
								{row.direction === "credit" ? "+" : "−"}{naira(row.amountNaira)}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		<div class="guru-card p-5">
			<h2 class="text-sm font-semibold text-[var(--ink)]">Downline roster</h2>
			{#if wallet.roster.length === 0}
				<p class="mt-3 text-xs text-[var(--muted)]">No downline yet. Share your link to build your team — the first referral wins and is locked forever.</p>
			{:else}
				<ul class="mt-3 divide-y divide-[var(--line)]">
					{#each wallet.roster as member (member.id)}
						<li class="flex items-center justify-between gap-3 py-2 text-xs">
							<div class="min-w-0">
								<p class="truncate font-medium text-[var(--ink)]">{member.name}</p>
								<p class="truncate text-[10.5px] text-[var(--muted)]">{member.email} · joined {new Date(member.joinedAt).toLocaleDateString()}</p>
							</div>
							<span class="shrink-0 font-semibold text-[var(--green)]">{naira(member.earnedFrom)}</span>
						</li>
					{/each}
				</ul>
			{/if}
			{#if wallet.payouts.length > 0}
				<h3 class="mt-5 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Payout requests</h3>
				<ul class="mt-2 space-y-1.5">
					{#each wallet.payouts as payout (payout.requestedAt)}
						<li class="flex items-center justify-between text-[11px]">
							<span class="text-[var(--ink-soft)]">{naira(payout.amountNaira)} · {new Date(payout.requestedAt).toLocaleDateString()}</span>
							<span class="guru-chip !text-[10px] {payout.status === "paid" ? "guru-chip-green" : ""}">{payout.status === "paid" ? "Paid to E-WIN" : "Pending"}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</section>

	<!-- Central strip -->
	<section class="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
		<p class="min-w-0 flex-1 text-[11.5px] text-[var(--muted)]">
			<strong class="text-[var(--ink)]">E-WIN central platform:</strong> your Guru AI earnings settle to the same E-WIN wallet you use across the ecosystem. Referrals captured here count platform-wide.
		</p>
		<a class="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--sky)] hover:underline" href="https://ewinproject.org" rel="noopener">Visit E-WIN Hub →</a>
	</section>
{/if}
