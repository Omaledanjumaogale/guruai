<script lang="ts">
	let {
		size = 36,
		wordmark = true,
		tagline = "Enterprise workspace",
		compact = false
	}: { size?: number; wordmark?: boolean; tagline?: string; compact?: boolean } = $props();
	const uid = `lg${Math.random().toString(36).slice(2, 8)}`;
</script>

<span class="inline-flex min-w-0 items-center gap-2.5">
	<svg
		width={size}
		height={size}
		viewBox="0 0 48 48"
		role="img"
		aria-label="Guru AI"
		class="shrink-0"
	>
		<defs>
			<radialGradient id="{uid}bg" cx="30%" cy="22%" r="95%">
				<stop offset="0" stop-color="#1b1520" />
				<stop offset=".55" stop-color="#0b0a10" />
				<stop offset="1" stop-color="#040405" />
			</radialGradient>
			<linearGradient id="{uid}ring" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#ff7a63" />
				<stop offset=".5" stop-color="#e8424f" />
				<stop offset="1" stop-color="#b02bd4" />
			</linearGradient>
			<linearGradient id="{uid}orbit" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#38bdf8" />
				<stop offset="1" stop-color="#8b7bff" />
			</linearGradient>
		</defs>
		<rect x="1" y="1" width="46" height="46" rx="14" fill="url(#{uid}bg)" stroke="rgba(255,255,255,0.14)" />
		<circle
			cx="24"
			cy="24"
			r="14.8"
			fill="none"
			stroke="url(#{uid}ring)"
			stroke-width="2.4"
			stroke-linecap="round"
			stroke-dasharray="67 25"
			transform="rotate(-112 24 24)"
		/>
		<path d="M30.6 17.7a9.6 9.6 0 1 0 1.4 10.2" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" />
		<path d="M26.2 24h6.6" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" />
		<ellipse
			cx="24"
			cy="24"
			rx="21"
			ry="8.2"
			fill="none"
			stroke="url(#{uid}orbit)"
			stroke-width="1.25"
			opacity="0.95"
			transform="rotate(-28 24 24)"
		/>
		<circle cx="40.2" cy="14.6" r="2.5" fill="#2dd4a0" stroke="#08080b" stroke-width="1" />
		<circle cx="7.2" cy="33" r="1.6" fill="#38bdf8" stroke="#08080b" stroke-width="0.7" />
	</svg>
	{#if wordmark}
		<span class="min-w-0">
			<span class="logo-word block" style={compact ? "font-size: 16px" : "font-size: 19px"}>Guru <em>AI</em></span>
			{#if tagline}
				<span class="logo-tag mt-0.5 block truncate">{tagline}</span>
			{/if}
		</span>
	{/if}
</span>
