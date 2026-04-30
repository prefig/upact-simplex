/**
 * SimpleXClient — substrate-side seam this adapter takes at construction.
 *
 * SimpleX-substrate-specific. Per `~/prefig/upact/docs/adapter-shapes.md`,
 * this is NOT a generalisable cross-adapter pattern — each adapter takes
 * substrate state in whatever shape its substrate's read interface requires.
 *
 * The four methods mirror the SimpleX daemon's WebSocket JSON-RPC commands:
 * `apiSetActiveUser`, `apiCreateActiveUser`, `apiListUsers` (filtered to the
 * active user), and `apiHideUser`. There is no `importUser` method — SimpleX
 * profile import operates at the SQLite-DB-file level (the `-d <prefix>`
 * flag) before the daemon connects, not as a WS command. Consumers wanting
 * to authenticate against an imported profile import the file first, then
 * call `setActiveUser`.
 *
 * Concurrency contract: implementations MAY assume serialised access from
 * the adapter — this adapter does not call multiple methods concurrently
 * on a single client. The daemon itself is single-tenant: only one active
 * user at a time, process-global. Two `SimpleXUpactAdapter` instances
 * against the same daemon share state — the second `authenticate` will
 * stomp the first.
 */
export interface SimpleXClient {
	/** Set the active user. Wraps `apiSetActiveUser(userId, viewPwd?)`. */
	setActiveUser(userId: number, viewPwd?: string): Promise<User | DaemonError>;

	/** Create a new user and set it active. Wraps `apiCreateActiveUser(profile)`. */
	createActiveUser(profile: LocalProfile): Promise<User | DaemonError>;

	/**
	 * Return the currently active user, or `null` if none is set.
	 * Rejects with a `DaemonError` (typically `{ kind: 'unreachable' }`)
	 * if the substrate is unreachable. The adapter's `currentIdentity`
	 * propagates the rejection rather than masking infrastructure
	 * failures as logged-out state.
	 */
	currentUser(): Promise<User | null>;

	/**
	 * Detach the active user from the daemon. Wraps `apiHideUser` or
	 * the equivalent close-active-session operation. Resolves to void
	 * regardless of whether a user was active.
	 */
	hideActiveUser(): Promise<void>;
}

/**
 * SimpleX substrate user shape. The adapter never surfaces this whole
 * object — it reads only `agentUserId` (for opaque id derivation),
 * `localDisplayName` (for display_hint), and `activeUser` (for capability
 * gating).
 *
 * Mirrors `@simplex-chat/types` User shape at the time of writing.
 * Fields marked optional may not appear on every daemon distribution.
 */
export interface User {
	/** Local int id, daemon-DB-scoped. NOT used for upact identity. */
	userId: number;
	/** UUID local to the agent DB. The closest stable identifier on this substrate; hashed into upact's opaque id. */
	agentUserId: string;
	/** Local int contact id. Not used by the adapter. */
	userContactId?: number;
	/** Chosen petname; trimmed and email-pattern-rejected before becoming `display_hint`. */
	localDisplayName: string;
	/** Substrate-defined profile object, pass-through for `createActiveUser`. */
	profile: LocalProfile;
	/** True iff this user is currently active on the daemon. */
	activeUser: boolean;
	/** Daemon-side ordering field. Not used by the adapter. */
	activeOrder?: number;
}

/**
 * Substrate-defined profile shape, mirrored from `@simplex-chat/types`.
 * The adapter passes this through to `createActiveUser` without inspection.
 */
export interface LocalProfile {
	displayName: string;
	fullName?: string;
	image?: string;
	[key: string]: unknown;
}

/**
 * Discriminated union of failure modes the daemon can report. The adapter
 * normalises these to upact `AuthError` codes; raw substrate text is not
 * propagated to callers verbatim.
 */
export type DaemonError =
	| { kind: 'unreachable' }
	| { kind: 'rejected'; reason?: string }
	| { kind: 'not-found' }
	| { kind: 'invalid-profile' }
	| { kind: 'unknown'; reason?: string };

/** Type guard for narrowing client method results. */
export function isDaemonError(value: unknown): value is DaemonError {
	if (typeof value !== 'object' || value === null) return false;
	const kind = (value as { kind?: unknown }).kind;
	return (
		kind === 'unreachable' ||
		kind === 'rejected' ||
		kind === 'not-found' ||
		kind === 'invalid-profile' ||
		kind === 'unknown'
	);
}
