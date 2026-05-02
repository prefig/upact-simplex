import type { Upactor } from '@prefig/upact';
import type { User } from './client.js';
import { capabilitiesFromUser } from './capabilities.js';

/**
 * Map a SimpleX substrate User into a port-shaped Upactor.
 *
 * Async because `id` derivation hashes the substrate's `agentUserId` UUID
 * via the Web Crypto API. SimpleX has no synchronously-available substrate
 * User in any meaningful sense (the daemon round-trip is a fact of the
 * substrate).
 *
 * PII stripping is enforced by construction — only the three allowed
 * Upactor fields (id, display_hint, capabilities) are placed on the
 * returned object. The substrate `User` shape is never surfaced; fields
 * like `userId`, `userContactId`, `profile`, `activeUser`, and
 * `activeOrder` are simply not read.
 *
 * Lifecycle was deferred from upact v0.1 by audit (no concrete consumer);
 * Phase C brings it back when concrete need surfaces.
 *
 * `display_hint` sourcing rules (per upact §4.2 MUST NOT clauses):
 *   - Trimmed.
 *   - Omitted when empty after trim.
 *   - Omitted when matches an email pattern. SimpleX's `localDisplayName`
 *     is user-chosen — a user could literally set their petname to
 *     `me@example.com`. The spec forbids email addresses as display
 *     hints, so the mapper rejects the email shape.
 */
export async function userToUpactor(user: User): Promise<Upactor> {
	const id = await deriveOpaqueId(user.agentUserId);
	const displayHint = sanitiseDisplayHint(user.localDisplayName);
	return {
		id,
		...(displayHint !== undefined ? { display_hint: displayHint } : {}),
		capabilities: capabilitiesFromUser(user),
	};
}

/**
 * @deprecated Renamed to `userToUpactor` for v0.1. This alias remains for
 * v0.1.x compatibility and will be removed in v0.2.
 */
export const userToIdentity: (user: User) => Promise<Upactor> = userToUpactor;

/**
 * Hash `agentUserId` (UUID) into a hex-encoded opaque identifier.
 *
 * Per upact §7.3, the `id` MUST be opaque to the application and not
 * reversible from any user-supplied identifier. Hashing the substrate
 * UUID with SHA-256 satisfies opacity; the mapping is deterministic per
 * `agentUserId`, so re-deriving `id` for the same user yields the same
 * value.
 */
async function deriveOpaqueId(agentUserId: string): Promise<string> {
	const data = new TextEncoder().encode(agentUserId);
	const digest = await crypto.subtle.digest('SHA-256', data);
	return bytesToHex(new Uint8Array(digest)).slice(0, 32);
}

function bytesToHex(bytes: Uint8Array): string {
	let hex = '';
	for (const byte of bytes) {
		hex += byte.toString(16).padStart(2, '0');
	}
	return hex;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitiseDisplayHint(raw: unknown): string | undefined {
	if (typeof raw !== 'string') return undefined;
	const trimmed = raw.trim();
	if (trimmed.length === 0) return undefined;
	if (EMAIL_PATTERN.test(trimmed)) return undefined;
	return trimmed;
}
