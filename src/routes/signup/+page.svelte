<script lang="ts">
	import { redirect } from "@sveltejs/kit";
	import { page } from "$app/state";

	// Shareable format: /signup?ref=CB-XXXXXXXX (or EWIN-… ecosystem links)
	const ref = page.url.searchParams.get("ref") ?? "";
	const next = page.url.searchParams.get("next") ?? "/home";
	redirect(307, `/login?mode=signup&ref=${encodeURIComponent(ref)}&next=${encodeURIComponent(next)}`);
</script>
