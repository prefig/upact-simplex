import type { Capability } from '@prefig/upact';
import type { User } from './client.js';

/**
 * Derive the upact capability set from a SimpleX substrate User.
 *
 * For v0.1, returns the empty set. The audit (CONTRIBUTING.md) found no
 * concrete consumer for SimpleX-specific capability declarations:
 * neither dyad nor any other shipped upact consumer branches on
 * `messaging` or `p2p_matching`, and the upact v0.1 capability vocabulary
 * is intentionally minimal (`'email' | 'recovery'` — see SPEC.md §5.1).
 *
 * **Substrate affordance is real, but lives outside the port for v0.1.**
 * SimpleX's substrate offers anonymous unidirectional messaging queues
 * (the `messaging` affordance) and registry-free peer-to-peer matching
 * (the `p2p_matching` affordance). Applications that want to use those
 * affordances reach the SimpleX SDK directly, which is a transparent
 * substrate coupling visible in `package.json` and reviewable in code.
 *
 * Capability declarations land in the upact vocabulary via §5.2
 * extension when a concrete consumer surfaces. Until then, the audit
 * keeps the surface minimal — declaring a capability nobody consumes is
 * pre-emptive and dilutes the binding.
 */
export function capabilitiesFromUser(_user: User): ReadonlySet<Capability> {
	return Object.freeze(new Set<Capability>());
}
