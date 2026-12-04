import { crons } from "./_generated/crons";
import internal from "./_generated/api";

/**
 * Scheduled jobs. Convex detects this file automatically.
 *
 * Nightly retention keeps the usageEvents table small so telemetry queries
 * (counts / modelHealth / recent) always read a bounded amount of data —
 * a core part of staying inside Convex free-tier egress and I/O limits.
 */
crons.daily("nightly-usage-retention", { hourUTC: 3, minuteUTC: 17 }, internal.usage.pruneOldInternal, {});
