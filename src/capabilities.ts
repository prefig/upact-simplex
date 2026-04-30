import type { Capability } from '@prefig/upact';
import type { User } from './client.js';

/**
 * Derive the upact capability set from a SimpleX substrate User.
 *
 * SimpleX exposes `messaging` (anonymous unidirectional queues) and
 * `p2p_matching` (substrate has no central registry; matching happens
 * peer-to-peer) when a user is active. No `email`, no `recovery` —
 * SimpleX has no email substrate and no recovery mechanism (losing the
 * profile = new identity, by design).
 *
 * Capabilities are substrate-uniform: when a user is active, both
 * capabilities are present; when inactive, neither.
 *
 * **Capability staleness:** SimpleX capabilities disappear when the
 * daemon's active user changes. Applications consuming this adapter
 * MUST re-check capability presence at use site, not snapshot at
 * identity-load. Documented in the conformance statement.
 */
export function capabilitiesFromUser(user: User): ReadonlySet<Capability> {
	const caps = new Set<Capability>();
	if (user.activeUser === true) {
		caps.add('messaging');
		caps.add('p2p_matching');
	}
	return Object.freeze(caps);
}
