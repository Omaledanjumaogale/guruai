<script lang="ts">
	import { installPrompt, installed, installDismissed, online, updateReady, dismissInstall, promptInstall, applyUpdate } from "$lib/pwa";

	const showInstall = $derived($installPrompt !== null && !$installed && !$installDismissed);

	// iOS Add-to-Home-Screen guidance: Safari exposes no install prompt, so
	// walk the user through the Share menu steps instead.
	const isIos = $derived(
		typeof navigator !== "undefined" &&
			/iPad|iPhone|iPod/.test(navigator.userAgent) &&
			!(window as unknown as { standalone?: boolean }).standalone
	);
	let iosGuideOpen = $state(false);
	let iosGuideDismissed = $state(typeof localStorage !== "undefined" && localStorage.getItem("guru.ios.guide") === "done");
	const showIosGuide = $derived(isIos && !$installed && !iosGuideDismissed && !iosGuideOpen);

	function openIosGuide() {
		iosGuideOpen = true;
	}
	function closeIosGuide() {
		iosGuideOpen = false;
		iosGuideDismissed = true;
		localStorage.setItem("guru.ios.guide", "done");
	}
	function dismissIosHint() {
		iosGuideDismissed = true;
		localStorage.setItem("guru.ios.guide", "done");
	}

	const iosSteps = [
		{ icon: "⇪", title: "Tap the Share button", body: "The square with an arrow, in Safari's toolbar at the bottom of the screen." },
		{ icon: "＋", title: 'Choose "Add to Home Screen"', body: "Scroll down the share sheet until you reach the Add to Home Screen row." },
		{ icon: "✔", title: "Tap Add", body: "Guru AI installs full-screen like a native app, with your workspace offline-ready." }
	];
</script>

{#if !$online}
	<div class="fixed bottom-20 left-1/2 z-40 w-[min(92vw,520px)] -translate-x-1/2 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--ink)] shadow-2xl backdrop-blur lg:bottom-5">
		<strong class="font-semibold">You are offline.</strong> Cached pages still open; data and AI calls resume when the connection returns.
	</div>
{/if}

{#if $updateReady}
	<div class="fixed bottom-20 left-1/2 z-40 flex w-[min(92vw,520px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--ink)] shadow-2xl backdrop-blur lg:bottom-5">
		<span class="flex items-center gap-2"><span class="h-1.5 w-1.5 rounded-full bg-[var(--green)]"></span>A new Guru AI build is ready.</span>
		<button class="guru-btn guru-btn-primary !px-3 !py-1.5 !text-xs" onclick={applyUpdate}>Reload</button>
	</div>
{/if}

{#if showIosGuide}
	<div class="fixed bottom-20 left-1/2 z-40 flex w-[min(92vw,520px)] -translate-x-1/2 items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 shadow-2xl backdrop-blur lg:bottom-5 lg:left-auto lg:right-5 lg:translate-x-0">
		<div class="min-w-0">
			<p class="text-sm font-bold text-[var(--ink)]">Install Guru AI on iPhone</p>
			<p class="mt-0.5 text-[11.5px] text-[var(--muted)]">Add it to your Home Screen for the full app experience.</p>
			<button class="mt-2 guru-btn guru-btn-primary !px-3 !py-1.5 !text-xs" onclick={openIosGuide}>Show me how</button>
		</div>
		<button class="rounded-lg p-1.5 text-[var(--muted)] transition hover:text-[var(--ink)]" onclick={dismissIosHint} aria-label="Dismiss iOS install hint">✕</button>
	</div>
{/if}

{#if iosGuideOpen}
	<div class="fixed inset-0 z-[90] grid place-items-center bg-black/60 px-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Add Guru AI to your iPhone Home Screen">
		<div class="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl">
			<p class="text-sm font-bold text-[var(--ink)]">Add Guru AI to your Home Screen</p>
			<p class="mt-0.5 text-[11.5px] text-[var(--muted)]">Three quick steps in Safari — no App Store needed.</p>
			<ol class="mt-4 space-y-3">
				{#each iosSteps as step (step.title)}
					<li class="flex items-start gap-3">
						<span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-sm font-bold text-[var(--accent)]">{step.icon}</span>
						<div>
							<p class="text-[13px] font-semibold text-[var(--ink)]">{step.title}</p>
							<p class="text-[11.5px] text-[var(--muted)]">{step.body}</p>
						</div>
					</li>
				{/each}
			</ol>
			<button class="guru-btn guru-btn-primary mt-5 w-full" onclick={closeIosGuide}>Got it</button>
		</div>
	</div>
{/if}

{#if showInstall}
	<div class="fixed bottom-36 left-1/2 z-40 flex w-[min(92vw,520px)] -translate-x-1/2 items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 shadow-2xl backdrop-blur lg:bottom-5 lg:left-auto lg:right-5 lg:translate-x-0">
		<div>
			<p class="text-sm font-bold text-[var(--ink)]">Install Guru AI</p>
			<p class="mt-0.5 text-[11.5px] text-[var(--muted)]">A full-screen workspace with an offline shell.</p>
		</div>
		<div class="flex shrink-0 items-center gap-1.5">
			<button class="guru-btn guru-btn-primary !px-3 !py-1.5 !text-xs" onclick={async () => { if (!(await promptInstall())) dismissInstall(); }}>Install</button>
			<button class="rounded-lg p-1.5 text-[var(--muted)] transition hover:text-[var(--ink)]" onclick={dismissInstall} aria-label="Dismiss install prompt">✕</button>
		</div>
	</div>
{/if}