export type NavItem = {
	href: string;
	label: string;
	/** Emoji-first badge shown before the label across nav, palette and headers. */
	emoji: string;
	icon: string;
	group: string;
	blurb: string;
	shortcut?: string;
	/** Permission required to see the entry (super admins bypass every check). */
	permission?: string;
	/** Hidden until the visitor has an account. */
	authOnly?: boolean;
};

/**
 * The harmonized Guru AI module map, emoji-first and grouped the E-WIN way:
 * Operate · Workforce · Capabilities · Govern. Every emoji below comes from
 * the ecosystem navigation vocabulary so the same mental model travels
 * across the platform.
 */
export const NAV: NavItem[] = [
	// ------------------------------------------------------ Operate 🏠
	{ href: "/home", label: "Mission Control", emoji: "🏠", icon: "home", group: "Operate", blurb: "Your workspace at a glance", shortcut: "H" },
	{ href: "/chat", label: "Chat", emoji: "💬", icon: "chat", group: "Operate", blurb: "Multi-model AI chat with GuruRoute", shortcut: "C" },
	{ href: "/notes", label: "Notes", emoji: "🖊️", icon: "notes", group: "Operate", blurb: "Keep-style pin, color and tag notes", shortcut: "N" },
	{ href: "/agents", label: "Agents", emoji: "🤖", icon: "agents", group: "Operate", blurb: "Build and run multi-step AI workflows" },
	{ href: "/inbox", label: "Inbox", emoji: "📥", icon: "inbox", group: "Operate", blurb: "Private conversations with the team", authOnly: true, permission: "messages.read.participant" },
	{ href: "/notifications", label: "Notifications", emoji: "⚡", icon: "notifications", group: "Operate", blurb: "Alerts, security notices and announcements", authOnly: true },

	// ---------------------------------------------------- Workforce 🤖
	{ href: "/team", label: "Agent roster", emoji: "🤖", icon: "team", group: "Workforce", blurb: "Directory, roles and plan coverage", authOnly: true, permission: "admin.users.read" },
	{ href: "/hub", label: "E-WIN Hub", emoji: "🤝", icon: "hub", group: "Workforce", blurb: "Central ecosystem identity and sync", authOnly: true },
	{ href: "/tools", label: "Tools", emoji: "🔧", icon: "tools", group: "Workforce", blurb: "Model grid: summarize, translate, analyze" },
	{ href: "/analytics", label: "Analytics", emoji: "📊", icon: "analytics", group: "Workforce", blurb: "Usage, reliability and workspace trends", authOnly: true },

	// -------------------------------------------------- Capabilities 🔧
	{ href: "/images", label: "Image Studio", emoji: "🖥️", icon: "images", group: "Capabilities", blurb: "Text-to-image generation (DeepAI engine)" },
	{ href: "/video", label: "Video Studio", emoji: "▶️", icon: "video", group: "Capabilities", blurb: "Text-to-video generation" },
	{ href: "/music", label: "Music Studio", emoji: "🎤", icon: "music", group: "Capabilities", blurb: "Text-to-music generation" },
	{ href: "/visuals", label: "Visuals", emoji: "🌌", icon: "visuals", group: "Capabilities", blurb: "Turn text into diagrams (Napkin-style)" },
	{ href: "/humanizer", label: "Humanizer", emoji: "🔁", icon: "humanizer", group: "Capabilities", blurb: "Rewrite AI text into natural human prose" },
	{ href: "/keywords", label: "Keywords", emoji: "🔍", icon: "keywords", group: "Capabilities", blurb: "Seed → question & comparison clusters" },
	{ href: "/transcript", label: "Knowledge", emoji: "📖", icon: "transcript", group: "Capabilities", blurb: "YouTube video → transcript + summary" },
	{ href: "/convert", label: "Convert", emoji: "💻", icon: "convert", group: "Capabilities", blurb: "Images, JSON/CSV/YAML, base64, units" },
	{ href: "/reverse-api", label: "Reverse API Lab", emoji: "🧪", icon: "reverse-api", group: "Capabilities", blurb: "HAR → typed API clients + key extractor" },
	{ href: "/connectors", label: "Connections", emoji: "🔗", icon: "connectors", group: "Capabilities", blurb: "API keys that power every engine" },
	{ href: "/models", label: "Model Hub", emoji: "🧠", icon: "models", group: "Capabilities", blurb: "GuruRoute model rules per task type" },

	// -------------------------------------------------------- Govern 🛡️
	{ href: "/admin", label: "Admin Console", emoji: "🛡️", icon: "admin", group: "Govern", blurb: "Accounts, approvals, broadcasts, audit", authOnly: true, permission: "admin.users.read" },
	{ href: "/roles", label: "Roles & Access", emoji: "🛂", icon: "roles", group: "Govern", blurb: "Request roles and see your permissions", authOnly: true },
	{ href: "/activity", label: "Audit trail", emoji: "🧾", icon: "activity", group: "Govern", blurb: "Your audit trail and workspace usage", authOnly: true },
	{ href: "/security", label: "Security", emoji: "🔐", icon: "security", group: "Govern", blurb: "Sessions, identity and account safety", authOnly: true },
	{ href: "/wallet", label: "Wallet", emoji: "💚", icon: "wallet", group: "Govern", blurb: "Referral earnings, E-WIN ID and payouts", authOnly: true },
	{ href: "/subscription", label: "Plan", emoji: "🏪", icon: "subscription", group: "Govern", blurb: "Entitlements, usage and plan history", authOnly: true },
	{ href: "/profile", label: "Profile", emoji: "🪪", icon: "profile", group: "Govern", blurb: "Your name, photo and public details", authOnly: true },
	{ href: "/settings", label: "Settings", emoji: "⚙️", icon: "settings", group: "Govern", blurb: "Workspace, install, deploy and data" }
];

export const GROUPS = ["Operate", "Workforce", "Capabilities", "Govern"];

/** Primary destinations for the mobile bottom bar. */
export const MOBILE_NAV = ["/home", "/chat", "/images", "/inbox", "/settings"].map((href) => NAV.find((n) => n.href === href)!);

/** Emoji-first title for a route — used by dashboard headers and palette. */
export function navTitle(href: string): string {
	const item = NAV.find((n) => n.href === href);
	return item ? `${item.emoji} ${item.label}` : href;
}
