import type { UserIdentity } from '@prefig/upact';
import type { User } from './client.js';
import { capabilitiesFromUser } from './capabilities.js';

/**
 * Map a SimpleX substrate User into a port-shaped UserIdentity.
 *
 * Async because `id` derivation hashes the substrate's `agentUserId` UUID
 * via the Web Crypto API. The mapper is exported as the only async helper
 * — there is no synchronous convenience export. SimpleX has no
 * synchronously-available substrate User in any meaningful sense (the
 * daemon round-trip is a fact of the substrate), and the cross-adapter
 * convention surfaced by best-practices research is that sync mappers
 * are a substrate-specific optimisation, never a port-level pattern.
 *
 * PII stripping is enforced by construction — only the four allowed
 * fields are placed on the returned object. The substrate `User` shape
 * is never surfaced; fields like `userId`, `userContactId`, `profile`,
 * `activeUser`, and `activeOrder` are simply not read.
 *
 * `display_hint` sourcing rules (per upact §4.2 MUST NOT clauses):
 *   - Trimmed.
 *   - Omitted when empty after trim.
 *   - Omitted when matches an email pattern. SimpleX's `localDisplayName`
 *     is user-chosen — a user could literally set their petname to
 *     `me@example.com`. The spec forbids email addresses as display
 *     hints, so the mapper rejects the email shape.
 */
export async function userToIdentity(user: User): Promise<UserIdentity> {
	const id = await deriveOpaqueId(user.agentUserId);
	const displayHint = sanitiseDisplayHint(user.localDisplayName);
	return {
		id,
		...(displayHint !== undefined ? { display_hint: displayHint } : {}),
		lifecycle: {
			issued_at: deriveIssuedAt(user),
			renewable: 'reauth',
		},
		capabilities: capabilitiesFromUser(user),
	};
}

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

/**
 * Derive `lifecycle.issued_at`. SimpleX's User shape doesn't always carry
 * a creation timestamp at the user level (the daemon-DB-scoped state is
 * the source of truth, and it's not always exposed). When the substrate
 * provides an explicit timestamp on the user or its profile, use that;
 * otherwise fall back to a stable per-process value.
 *
 * Implementation note: this is a best-effort field — upact applications
 * should not rely on `issued_at` for cryptographic timing.
 */
function deriveIssuedAt(user: User): string {
	const profile = user.profile as { createdAt?: unknown } | undefined;
	const profileCreatedAt = profile?.createdAt;
	if (typeof profileCreatedAt === 'string' && profileCreatedAt.length > 0) {
		return profileCreatedAt;
	}
	return new Date(0).toISOString();
}
