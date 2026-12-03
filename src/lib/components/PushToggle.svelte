<script lang="ts">
	import { pushState, pushBusy, enablePush, disablePush, refreshPushState } from "$lib/pwa";
	import { session } from "$lib/auth";
	import { toastOk, toastErr } from "$lib/stores";
	import { onMount } from "svelte";

	let open = $state(false);

	onMount(() => {
		refreshPushState();
	});

	async function toggle() {
		if ($pushState === "on") {
			await disablePush();
			toastOk("Alerts turned off on this device.");
			return;
		}
		const result = await enablePush();
		if (result === "on") {
			toastOk("Alerts enabled on this device.");
			open = false;
			try {
				const { mx } = await import("$lib/convex");
				await mx("push.sendTest", { token: $session });
			} catch {
				/* test push is best-effort */
			}
		} else if (result === "denied") {
			toastErr("Alerts blocked in the browser — allow notifications for this site to receive alerts.");
		} else if (result === "unsupported") {
			toastErr("This browser does not support web push — in-app alerts remain active.");
		} else if (result === "error") {
			toastErr("Could not enable alerts — try again in a moment.");
		}
	}

	const label = $derived($pushState === "on" ? "Alerts on" : "Enable alerts");
</script>

<div class="relative">
	<button
		class="grid h-9 w-9 place-items-center rounded-lg border text-[var(--ink-soft)] transition hover:border-[var(--line-strong)] hover:text-[var(--ink)] {$pushState ===
		'on'
			? "border-[var(--green)]/40 bg-[var(--green-soft)] text-[var(--green)]"
			: "border-[var(--line)]"}"
		onclick={() => (open = !open)}
		aria-label={$pushState === "on" ? "Alerts enabled on this device" : "Enable alerts on this device"}
		title="Push alerts on this device"
	>
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true">
			<path d="M6 9a6 6 0 1 1 12 0c0 4.4 1.4 5.6 1.9 6.2.3.4 0 .8-.5.8H4.6c-.5 0-.8-.4-.5-.8C4.6 14.6 6 13.4 6 9Z" />
			<path d="M10 19.2a2.2 2.2 0 0 0 4 0" />
		</svg>
		{#if $pushState === "on"}<span class="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--green)]"></span>{/if}
	</button>

	{#if open}
		<div class="fixed inset-0 z-40" onclick={() => (open = false)} aria-hidden="true"></div>
		<div class="absolute right-0 top-11 z-50 w-[min(88vw,300px)] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-2xl">
			<p class="text-[12.5px] font-bold text-[var(--ink)]">Alerts on this device</p>
			<p class="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
				{#if $pushState === "on"}
					Push alerts are live here — messages, security notices and announcements reach this device even when the app is closed.
				{:else if $pushState === "denied"}
					Alerts are blocked in the browser. Allow notifications for this site in the browser settings, then retry.
				{:else if $pushState === "unsupported"}
					This browser does not support web push. In-app alerts stay active everywhere.
				{:else}
					Turn on push alerts so messages, security notices and announcements reach you instantly — even when the app is closed.
				{/if}
			</p>
			<button
				class="guru-btn guru-btn-primary mt-3 w-full !py-1.5 !text-[12px]"
				onclick={toggle}
				disabled={$pushBusy || $pushState === "unsupported" || !$session}
			>
				{$pushBusy ? "Working…" : $pushState === "on" ? "Turn off on this device" : "Enable alerts"}
			</button>
			{#if !$session}
				<p class="mt-2 text-center text-[10.5px] text-[var(--muted)]">Sign in to register this device.</p>
			{/if}
		</div>
	{/if}
</div>
