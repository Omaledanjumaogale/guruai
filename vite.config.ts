import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [tailwindcss(), sveltekit({ preprocess: vitePreprocess(), adapter: adapter({
			pages: "build",
			assets: "build",
			fallback: "index.html",
			strict: false
		}), // The app is a client-rendered SPA. The skip link targets #main, which is
		// mounted during hydration, so prerender cannot see it; the fallback shell
		// is authoritative for every route.
		prerender: { handleMissingId: "ignore" }, alias: { $lib: "./src/lib" } })],
	build: {
		target: "es2022"
	},
	server: {
		port: 5173
	}
});
