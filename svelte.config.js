import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		// The app is a client-rendered SPA. The skip link targets #main, which is
		// mounted during hydration, so prerender cannot see it; the fallback shell
		// is authoritative for every route.
		prerender: { handleMissingId: "ignore" },
		adapter: adapter({
			pages: "build",
			assets: "build",
			fallback: "index.html",
			strict: false
		})
	}
};

export default config;
