/** Resolve a local Chromium for the browser audits.
 *
 * playwright-core does not download browsers. Prefer an explicit
 * BROWSER_EXECUTABLE, then the common Edge/Chrome locations, and finally let
 * Playwright find an installed Edge channel. Scripts fail with a clear message
 * instead of silently skipping an audit.
 */
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

const CANDIDATES = [
	process.env.BROWSER_EXECUTABLE,
	"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
	"C:/Program Files/Microsoft/Edge/Application/msedge.exe",
	"C:/Program Files/Google/Chrome/Application/chrome.exe",
	"C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
	"/usr/bin/google-chrome",
	"/usr/bin/chromium",
	"/usr/bin/chromium-browser",
	"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);

export async function launchBrowser() {
	const executablePath = CANDIDATES.find((candidate) => existsSync(candidate));
	if (executablePath) return chromium.launch({ executablePath, headless: true });
	return chromium.launch({ channel: "msedge", headless: true });
}
