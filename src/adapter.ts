import type {
	AuthError,
	IdentityPort,
	Session,
	UserIdentity,
} from '@prefig/upact';
import type {
	DaemonError,
	LocalProfile,
	SimpleXClient,
	User,
} from './client.js';
import { isDaemonError } from './client.js';
import { userToIdentity } from './identity-mapper.js';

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
 * Thrown by `currentIdentity` when the substrate is unreachable. SHOULD-
 * clause deviation from upact §6.2 (which says `currentIdentity` returns
 * `UserIdentity | null`) — returning `null` would conflate "logged-out
 * user" with "infrastructure outage." Documented in the conformance
 * statement.
 */
export class SubstrateUnavailableError extends Error {
	readonly kind = 'substrate_unavailable' as const;
	constructor(message = 'SimpleX substrate is unreachable') {
		super(message);
		this.name = 'SubstrateUnavailableError';
	}
}

/**
 * Wraps the substrate session at runtime so casts and `JSON.stringify`
 * cannot decompose it into substrate fields. Per upact §7.4 — applications
 * MUST NOT decode, decompose, or extract claims from a Session.
 */
class OpaqueSubstrateSession {
	#held: User;
	constructor(held: User) {
		this.#held = held;
	}
	/** Adapter-internal accessor; not part of the port surface. */
	_unwrap(): User {
		return this.#held;
	}
	toJSON(): string {
		return '[upact:simplex:session]';
	}
}

/**
 * Adapter that conforms a SimpleX Chat substrate to the upact
 * `IdentityPort`. **Per-instance**, not per-request — SimpleX is not
 * request-bound (no SSR cookies; the substrate is a local daemon
 * connection). The consumer establishes the daemon connection via a
 * `SimpleXClient` implementation and passes that into the constructor.
 *
 * **Single-profile-loaded constraint:** the SimpleX daemon is single-
 * tenant per process. Two `SimpleXUpactAdapter` instances against the
 * same daemon share state — the second `authenticate` will stomp the
 * first. Applications should run at most one adapter per daemon process.
 *
 * **`currentIdentity` SHOULD-clause deviation:** throws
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
export class SimpleXUpactAdapter implements IdentityPort {
	constructor(private readonly client: SimpleXClient) {}

	async authenticate(
		credential: unknown,
	): Promise<Session | AuthError> {
		if (!isSimpleXCredential(credential)) {
			return {
				code: 'credential_invalid',
				message: 'unrecognised credential shape',
			};
		}
		const result =
			credential.kind === 'load-profile'
				? await this.client.setActiveUser(credential.userId, credential.viewPwd)
				: await this.client.createActiveUser(credential.profile);
		if (isDaemonError(result)) {
			return daemonErrorToAuthError(result);
		}
		if (!isLikelyUser(result)) {
			return {
				code: 'auth_failed',
				message: 'substrate returned a malformed User',
			};
		}
		return wrapSession(result);
	}

	async currentIdentity(_request: Request): Promise<UserIdentity | null> {
		let user: User | null;
		try {
			user = await this.client.currentUser();
		} catch (error) {
			if (isDaemonError(error)) {
				throw new SubstrateUnavailableError(
					describeDaemonError(error),
				);
			}
			throw new SubstrateUnavailableError(
				'unexpected error reading current user',
			);
		}
		if (user === null) return null;
		if (!isLikelyUser(user)) {
			throw new SubstrateUnavailableError(
				'substrate returned a malformed User',
			);
		}
		return await userToIdentity(user);
	}

	async invalidate(_session: Session): Promise<void> {
		await this.client.hideActiveUser();
	}

	async issueRenewal(
		identity: UserIdentity,
		_evidence: unknown,
	): Promise<UserIdentity | null> {
		let user: User | null;
		try {
			user = await this.client.currentUser();
		} catch {
			return null;
		}
		if (user === null || !isLikelyUser(user)) return null;
		const refreshed = await userToIdentity(user);
		if (refreshed.id !== identity.id) {
			return null;
		}
		return refreshed;
	}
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

function wrapSession(held: User): Session {
	return new OpaqueSubstrateSession(held) as unknown as Session;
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
