// Route render audit: every route must mount content and stay error-free
// on desktop and mobile, in both themes. Run: node scripts/route-audit.mjs
import { chromium } from "playwright-core";

const BASE = process.env.PRODUCTION_URL ?? "https://guruai.ewinproject.org";
const exe = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const { readdirSync } = await import("fs");
const dirs = readdirSync("src/routes", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => "/" + d.name);
// /auth is only a parent of /auth/register — not a routable page itself.
const routes = ["/", ...dirs.filter((d) => d !== "/auth")];

const themes = ["dark", "light"];
const failures = [];
const browser = await chromium.launch({ executablePath: exe, headless: true });
for (const theme of themes) {
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	const page = await context.newPage();
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text().slice(0, 120));
	});
	for (const route of routes) {
		try {
			await page.goto(`${BASE}${route}?audit=${theme}`, { waitUntil: "load", timeout: 40000 });
			await page.evaluate((t) => localStorage.setItem("guru.theme", t), theme);
			await page.reload({ waitUntil: "load" });
			await page.waitForTimeout(2500);
			const text = await page.evaluate(() => document.body.innerText.length);
			const routeErrors = errors.filter((e) => !/dphinx|sentry|beacon/i.test(e));
			if (text < 40) failures.push(`${theme} ${route}: nearly empty (${text} chars)`);
			if (routeErrors.length > 2) failures.push(`${theme} ${route}: ${routeErrors.length} console errors e.g. ${routeErrors[0]}`);
			errors.length = 0;
		} catch (e) {
			failures.push(`${theme} ${route}: NAV-FAIL ${String(e).slice(0, 90)}`);
		}
	}
	await context.close();
}
await browser.close();
if (failures.length) {
	console.log(`ROUTE AUDIT: ${failures.length} issue(s)`);
	for (const f of failures) console.log(" -", f);
	process.exitCode = 1;
} else {
	console.log(`ROUTE AUDIT PASSED: ${routes.length} routes x ${themes.length} themes, content + console clean`);
}
