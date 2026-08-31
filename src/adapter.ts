import type {
	AuthError,
	IdentityPort,
	Session,
	Upactor,
} from '@prefig/upact';
import { SubstrateUnavailableError } from '@prefig/upact';
import { createSessionBox } from '@prefig/upact/internal';
import type {
	DaemonError,
	LocalProfile,
	SimpleXClient,
	User,
} from './client.js';
import { isDaemonError } from './client.js';
import { userToUpactor } from './identity-mapper.js';

export { SubstrateUnavailableError };

/**
 * Credential shape this adapter accepts. Tagged union — discriminated by
 * `kind`. Anything that is not one of these shapes is rejected by
 * `authenticate` with `AuthError({ code: 'credential_invalid' })` before
 * any substrate call is made.
 *
 * Note the absence of a `'import'` kind: SimpleX profile import operates
 * at the SQLite-DB-file level (the `-d <prefix>` flag) before the daemon
 * connects, not as a WebSocket command. Consumers wanting to authenticate
 * against an imported profile import the file first, then call
 * `authenticate` with `kind: 'load-profile'`.
 */
export type SimpleXCredential =
	| { kind: 'load-profile'; userId: number; viewPwd?: string }
	| { kind: 'create-profile'; profile: LocalProfile };

/**
 * Adapter that conforms a SimpleX Chat substrate to the upact
 * `IdentityPort`. **Per-instance**, not per-request — SimpleX is not
 * request-bound (no SSR cookies; the substrate is a local daemon
 * connection). The consumer establishes the daemon connection via a
 * `SimpleXClient` implementation and passes it into the factory.
 *
 * Substrate state is held in closure scope. The returned `IdentityPort`
 * does not surface the `SimpleXClient` via reflection
 * (`(adapter as any).client === undefined`,
 * `Object.keys(adapter)` does not surface it). Decision 11 / SPEC.md
 * §7.5 conformance verified across sixteen reflection vectors in
 * `tests/back-channel.test.ts`.
 *
 * Factory-only. No class form: the audit (CONTRIBUTING.md) found no
 * concrete forward-looking use case that the factory does not satisfy.
 *
 * **Single-profile-loaded constraint:** the SimpleX daemon is single-
 * tenant per process. Two adapter instances against the same daemon
 * share state — the second `authenticate` will stomp the first.
 * Applications should run at most one adapter per daemon process.
 *
 * **`currentUpactor` SHOULD-clause deviation:** throws
 * `SubstrateUnavailableError` on substrate-down rather than returning
 * `null`, to distinguish "no active user" (logged-out) from "daemon
 * unreachable" (infrastructure outage).
 *
 * **`issueRenewal` substrate-specific behaviour:** detects id rotation.
 * If the freshly-read user has a derived `id` different from
 * `identity.id` (because the user re-imported a profile or re-keyed),
 * the operation returns `null` (renewal-refused). Diverges from
 * `@prefig/upact-supabase`, which always renews the cookie holder.
 */
export function createSimpleXAdapter(client: SimpleXClient): IdentityPort {
	const box = createSessionBox<User>();
	return {
		async authenticate(credential: unknown): Promise<Session | AuthError> {
			if (!isSimpleXCredential(credential)) {
				return {
					code: 'credential_invalid',
					message: 'unrecognised credential shape',
				};
			}
			const result =
				credential.kind === 'load-profile'
					? await client.setActiveUser(credential.userId, credential.viewPwd)
					: await client.createActiveUser(credential.profile);
			if (isDaemonError(result)) {
				return daemonErrorToAuthError(result);
			}
			if (!isLikelyUser(result)) {
				return {
					code: 'auth_failed',
					message: 'substrate returned a malformed User',
				};
			}
			return box.seal(result);
		},

		async currentUpactor(_request: Request): Promise<Upactor | null> {
			let user: User | null;
			try {
				user = await client.currentUser();
			} catch (error) {
				if (isDaemonError(error)) {
					throw new SubstrateUnavailableError(describeDaemonError(error));
				}
				throw new SubstrateUnavailableError('unexpected error reading current user');
			}
			if (user === null) return null;
			if (!isLikelyUser(user)) {
				throw new SubstrateUnavailableError('substrate returned a malformed User');
			}
			return await userToUpactor(user);
		},

		async invalidate(_session: Session): Promise<void> {
			await client.hideActiveUser();
		},

		async issueRenewal(
			identity: Upactor,
			_evidence: unknown,
		): Promise<Upactor | null> {
			let user: User | null;
			try {
				user = await client.currentUser();
			} catch {
				return null;
			}
			if (user === null || !isLikelyUser(user)) return null;
			const refreshed = await userToUpactor(user);
			if (refreshed.id !== identity.id) {
				return null;
			}
			return refreshed;
		},
	};
}

function isSimpleXCredential(value: unknown): value is SimpleXCredential {
	if (typeof value !== 'object' || value === null) return false;
	const candidate = value as { kind?: unknown };
	if (candidate.kind === 'load-profile') {
		const c = value as { userId?: unknown };
		return typeof c.userId === 'number' && Number.isFinite(c.userId);
	}
	if (candidate.kind === 'create-profile') {
		const c = value as { profile?: unknown };
		return (
			typeof c.profile === 'object' &&
			c.profile !== null &&
			typeof (c.profile as { displayName?: unknown }).displayName === 'string'
		);
	}
	return false;
}

function isLikelyUser(value: unknown): value is User {
	if (typeof value !== 'object' || value === null) return false;
	const u = value as Record<string, unknown>;
	return (
		typeof u.userId === 'number' &&
		typeof u.agentUserId === 'string' &&
		u.agentUserId.length > 0 &&
		typeof u.localDisplayName === 'string' &&
		typeof u.activeUser === 'boolean' &&
		typeof u.profile === 'object' &&
		u.profile !== null
	);
}

function daemonErrorToAuthError(err: DaemonError): AuthError {
	switch (err.kind) {
		case 'unreachable':
			return {
				code: 'substrate_unavailable',
				message: 'SimpleX substrate is unreachable',
			};
		case 'not-found':
			return {
				code: 'identity_unavailable',
				message: 'no such user on this substrate',
			};
		case 'rejected':
			return {
				code: 'credential_rejected',
				message: 'substrate rejected the credential',
			};
		case 'invalid-profile':
			return {
				code: 'credential_invalid',
				message: 'profile shape was rejected by the substrate',
			};
		case 'unknown':
			return {
				code: 'auth_failed',
				message: 'authentication failed',
			};
		default: {
			const _exhaustive: never = err;
			void _exhaustive;
			return {
				code: 'auth_failed',
				message: 'authentication failed',
			};
		}
	}
}

function describeDaemonError(err: DaemonError): string {
	if (err.kind === 'unreachable') return 'SimpleX daemon is unreachable';
	return `SimpleX substrate error: ${err.kind}`;
}
