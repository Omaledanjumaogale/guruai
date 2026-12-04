// Light-theme readability spot check on the keywords page.
import { chromium } from "playwright-core";

const BASE = process.env.PRODUCTION_URL ?? "https://guruai.ewinproject.org";
const exe = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: exe, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(BASE + "/keywords", { waitUntil: "load", timeout: 40000 });
await page.evaluate(() => localStorage.setItem("guru.theme", "light"));
await page.reload({ waitUntil: "load" });
await page.waitForTimeout(3000);
await page.fill("input[type=search], input.guru-input", "workforce").catch(() => {});
await page.keyboard.press("Enter").catch(() => {});
await page.waitForTimeout(6000);
const styles = await page.evaluate(() => {
	const chips = [...document.querySelectorAll("span.rounded-full")].slice(0, 3);
	const body = getComputedStyle(document.body);
	return {
		ink: body.color,
		theme: document.documentElement.dataset.theme,
		chips: chips.map((c) => ({ color: getComputedStyle(c).color, bg: getComputedStyle(c).backgroundColor, text: c.textContent?.slice(0, 30) }))
	};
});
console.log(JSON.stringify(styles, null, 1));
await page.screenshot({ path: "tmp-light-keywords.png", fullPage: false });
await browser.close();
