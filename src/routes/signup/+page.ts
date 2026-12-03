import { redirect } from "@sveltejs/kit";
import type { PageLoad } from "./$types";

// Ecosystem shareable format: /signup?ref=CB-XXXXXXXX (carried into signup).
export const load: PageLoad = ({ url }) => {
	const ref = url.searchParams.get("ref") ?? "";
	const next = url.searchParams.get("next") ?? "/home";
	redirect(307, `/login?mode=signup&ref=${encodeURIComponent(ref)}&next=${encodeURIComponent(next)}`);
};
