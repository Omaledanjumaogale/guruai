<script lang="ts">
	import { redirect } from "@sveltejs/kit";
	import { page } from "$app/state";

	// Ecosystem link format: /auth/register?ref=CB-XXXXXXXX — carried into the
	// signup flow at /login so the referral banner and code survive the hop.
	const ref = page.url.searchParams.get("ref") ?? "";
	const next = page.url.searchParams.get("next") ?? "/home";
	redirect(307, `/login?mode=signup&ref=${encodeURIComponent(ref)}&next=${encodeURIComponent(next)}`);
</script>
