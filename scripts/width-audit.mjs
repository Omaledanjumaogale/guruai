// Width audit: 320–430 + tablet, on the live production app, via installed Edge.
import { chromium } from "playwright-core";

const BASE = process.env.PRODUCTION_URL ?? "https://guruai.ewinproject.org";
const VIEWPORTS = [
	{ name: "320px phone", width: 320, height: 640 },
	{ name: "375px iPhone", width: 375, height: 812 },
	{ name: "430px phone", width: 430, height: 932 },
	{ name: "768px tablet", width: 768, height: 1024 }
];
const ROUTES = (process.env.ROUTES ? process.env.ROUTES.split(",") : null) ?? ["/", "/login", "/home", "/wallet", "/chat", "/notes", "/agents", "/images", "/keywords", "/convert", "/notes", "/reverse-api", "/connectors", "/models", "/settings", "/subscription", "/profile", "/roles", "/security", "/team", "/admin", "/hub", "/analytics", "/activity", "/inbox", "/notifications", "/visuals", "/humanizer", "/tools", "/transcript", "/video", "/music"];

const exe = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ channel: undefined, executablePath: exe, headless: true });
const failures = [];
for (const vp of VIEWPORTS) {
	const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
	const page = await context.newPage();
	for (const route of ROUTES) {
		try {
			for (let attempt = 0; ; attempt++) {
				try {
					await page.goto(BASE + route, { waitUntil: "load", timeout: 30000 });
					break;
				} catch (navError) {
					if (attempt >= 1) throw navError;
					await page.waitForTimeout(1200);
				}
			}
			await page.waitForTimeout(2500);
			const overflow = await page.evaluate(() => {
				const doc = document.documentElement;
				const over = doc.scrollWidth - doc.clientWidth;
				if (over <= 2) return null;
				// find the widest offenders
				const offenders = [...document.querySelectorAll("*")]
					.map((el) => ({ w: el.scrollWidth, cls: (el.className && String(el.className).slice(0, 60)) || el.tagName }))
					.filter((e) => e.w > doc.clientWidth + 4)
					.filter((e) => !/^(HTML|BODY)/.test(e.cls))
					.sort((a, b) => b.w - a.w)
					.slice(0, 14)
					.map((e) => `${e.w}px ${e.cls}`);
				return { over, offenders };
			});
			if (overflow) failures.push(`${vp.name} ${route}: +${overflow.over}px [${overflow.offenders.join(" | ")}]`);
		} catch (e) {
			failures.push(`${vp.name} ${route}: NAV-FAIL ${String(e).slice(0, 80)}`);
		}
	}
	await context.close();
}
await browser.close();
if (failures.length) {
	console.log(`WIDTH AUDIT: ${failures.length} issue(s)`);
	for (const f of failures) console.log(" -", f);
	process.exitCode = 1;
} else {
	console.log(`WIDTH AUDIT PASSED: no horizontal overflow on ${VIEWPORTS.length} viewports x ${ROUTES.length} routes`);
}
