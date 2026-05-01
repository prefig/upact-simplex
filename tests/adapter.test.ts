import { describe, it, expect, vi } from 'vitest';
import type { AuthError } from '@prefig/upact';
import {
	createSimpleXAdapter,
	SubstrateUnavailableError,
} from '../src/adapter.js';
import type { DaemonError } from '../src/client.js';
import { makeClient } from './fixtures/client.js';
import { makeUser, makeProfile } from './fixtures/user.js';

const fakeRequest = new Request('http://localhost/');

function isAuthError(value: unknown): value is AuthError {
	return (
		typeof value === 'object' &&
		value !== null &&
		'code' in value &&
		'message' in value &&
		typeof (value as { code: unknown }).code === 'string'
	);
}

describe('createSimpleXAdapter — currentUpactor', () => {
	it('returns a Upactor for the active user', async () => {
		const { client } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		expect(identity).not.toBeNull();
		// SimpleX adapter declares no capabilities for v0.1
		expect(identity?.capabilities.size).toBe(0);
	});

	it('returns null when no user is active', async () => {
		const { client } = makeClient({
			currentUser: vi.fn().mockResolvedValue(null),
		});
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		expect(identity).toBeNull();
	});

	it('throws SubstrateUnavailableError when the daemon rejects with unreachable', async () => {
		const { client } = makeClient({
			currentUser: vi.fn().mockRejectedValue({ kind: 'unreachable' } as DaemonError),
		});
		const adapter = createSimpleXAdapter(client);
		await expect(adapter.currentUpactor(fakeRequest)).rejects.toBeInstanceOf(
			SubstrateUnavailableError,
		);
	});

	it('throws SubstrateUnavailableError when currentUser rejects with an unexpected error', async () => {
		const { client } = makeClient({
			currentUser: vi.fn().mockRejectedValue(new Error('something else broke')),
		});
		const adapter = createSimpleXAdapter(client);
		await expect(adapter.currentUpactor(fakeRequest)).rejects.toBeInstanceOf(
			SubstrateUnavailableError,
		);
	});

	it('throws SubstrateUnavailableError when the daemon returns a malformed User', async () => {
		const { client } = makeClient({
			currentUser: vi.fn().mockResolvedValue({ wrong: 'shape' }),
		});
		const adapter = createSimpleXAdapter(client);
		await expect(adapter.currentUpactor(fakeRequest)).rejects.toBeInstanceOf(
			SubstrateUnavailableError,
		);
	});

	it('strips substrate fields from the returned Upactor', async () => {
		const { client } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		const json = JSON.stringify(identity);
		expect(json).not.toContain('agentUserId');
		expect(json).not.toContain('userContactId');
		expect(json).not.toContain('profile');
		expect(json).not.toContain('activeUser');
	});

	it('Object.keys allowlist matches across distinct user fixtures', async () => {
		const userA = makeUser({
			agentUserId: 'uuid-a',
			localDisplayName: 'Alice',
		});
		const userB = makeUser({
			agentUserId: 'uuid-b',
			localDisplayName: '',
		});
		const sequence = vi
			.fn()
			.mockResolvedValueOnce(userA)
			.mockResolvedValueOnce(userB);
		const { client } = makeClient({ currentUser: sequence });
		const adapter = createSimpleXAdapter(client);
		const idA = await adapter.currentUpactor(fakeRequest);
		const idB = await adapter.currentUpactor(fakeRequest);
		expect(Object.keys(idA!).sort()).toEqual([
			'capabilities',
			'display_hint',
			'id',
		]);
		expect(Object.keys(idB!).sort()).toEqual(['capabilities', 'id']);
	});
});

describe('createSimpleXAdapter — authenticate', () => {
	it('dispatches load-profile credentials to setActiveUser', async () => {
		const { client, mock } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const result = await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
		});
		expect(mock.setActiveUser).toHaveBeenCalledOnce();
		expect(mock.setActiveUser).toHaveBeenCalledWith(1, undefined);
		expect(mock.createActiveUser).not.toHaveBeenCalled();
		expect(isAuthError(result)).toBe(false);
	});

	it('dispatches load-profile credentials with viewPwd', async () => {
		const { client, mock } = makeClient();
		const adapter = createSimpleXAdapter(client);
		await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
			viewPwd: 'secret',
		});
		expect(mock.setActiveUser).toHaveBeenCalledWith(1, 'secret');
	});

	it('dispatches create-profile credentials to createActiveUser', async () => {
		const { client, mock } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const profile = makeProfile({ displayName: 'Bob' });
		const result = await adapter.authenticate({ kind: 'create-profile', profile });
		expect(mock.createActiveUser).toHaveBeenCalledOnce();
		expect(mock.createActiveUser).toHaveBeenCalledWith(profile);
		expect(mock.setActiveUser).not.toHaveBeenCalled();
		expect(isAuthError(result)).toBe(false);
	});

	it.each([
		['null', null],
		['undefined', undefined],
		['a string', 'hunter2'],
		['empty object', {}],
		['object missing kind', { userId: 1 }],
		['unknown kind', { kind: 'wat', userId: 1 }],
		['load-profile missing userId', { kind: 'load-profile' }],
		['load-profile with non-numeric userId', { kind: 'load-profile', userId: 'one' }],
		['load-profile with non-finite userId', { kind: 'load-profile', userId: Number.NaN }],
		['create-profile missing profile', { kind: 'create-profile' }],
		['create-profile with non-object profile', { kind: 'create-profile', profile: 'Alice' }],
		[
			'create-profile profile missing displayName',
			{ kind: 'create-profile', profile: { fullName: 'Alice' } },
		],
	])('rejects malformed credential (%s) without calling the substrate', async (_, credential) => {
		const { client, mock } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const result = await adapter.authenticate(credential);
		expect(isAuthError(result)).toBe(true);
		expect((result as AuthError).code).toBe('credential_invalid');
		expect(mock.setActiveUser).not.toHaveBeenCalled();
		expect(mock.createActiveUser).not.toHaveBeenCalled();
	});

	it.each([
		['unreachable', 'substrate_unavailable'],
		['not-found', 'identity_unavailable'],
		['rejected', 'credential_rejected'],
		['invalid-profile', 'credential_invalid'],
		['unknown', 'auth_failed'],
	])(
		'maps DaemonError(%s) to AuthError(%s)',
		async (daemonKind, expectedCode) => {
			const daemonError: DaemonError = { kind: daemonKind } as DaemonError;
			const { client } = makeClient({
				setActiveUser: vi.fn().mockResolvedValue(daemonError),
			});
			const adapter = createSimpleXAdapter(client);
			const result = await adapter.authenticate({
				kind: 'load-profile',
				userId: 1,
			});
			expect(isAuthError(result)).toBe(true);
			expect((result as AuthError).code).toBe(expectedCode);
		},
	);

	it('does not propagate raw substrate text from rejected DaemonError', async () => {
		const sensitive = 'INTERNAL: bad password for user-1234@example.com';
		const { client } = makeClient({
			setActiveUser: vi.fn().mockResolvedValue({
				kind: 'rejected',
				reason: sensitive,
			} as DaemonError),
		});
		const adapter = createSimpleXAdapter(client);
		const result = await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
		});
		expect((result as AuthError).message).not.toContain(sensitive);
		expect((result as AuthError).message).not.toContain('@example.com');
	});

	it('returns auth_failed when the substrate yields a malformed User', async () => {
		const { client } = makeClient({
			setActiveUser: vi.fn().mockResolvedValue({ wrong: 'shape' }),
		});
		const adapter = createSimpleXAdapter(client);
		const result = await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
		});
		expect((result as AuthError).code).toBe('auth_failed');
	});

	it('returns auth_failed when User has empty agentUserId', async () => {
		const { client } = makeClient({
			setActiveUser: vi.fn().mockResolvedValue(makeUser({ agentUserId: '' })),
		});
		const adapter = createSimpleXAdapter(client);
		const result = await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
		});
		expect((result as AuthError).code).toBe('auth_failed');
	});

	it('Session is runtime-opaque: JSON.stringify yields the opaque token', async () => {
		const { client } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const session = await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
		});
		expect(isAuthError(session)).toBe(false);
		const json = JSON.stringify(session);
		expect(json).toBe('"[upact:session]"');
		expect(json).not.toContain('agentUserId');
		expect(json).not.toContain('Alice');
	});

	it('Session does not expose substrate fields via property access', async () => {
		const { client } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const session = (await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
		})) as unknown as Record<string, unknown>;
		expect(session['agentUserId']).toBeUndefined();
		expect(session['userId']).toBeUndefined();
		expect(session['profile']).toBeUndefined();
		expect(session['localDisplayName']).toBeUndefined();
	});
});

describe('createSimpleXAdapter — invalidate', () => {
	it('calls hideActiveUser and resolves to void', async () => {
		const { client, mock } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const session = (await adapter.authenticate({
			kind: 'load-profile',
			userId: 1,
		})) as never;
		const result = await adapter.invalidate(session);
		expect(result).toBeUndefined();
		expect(mock.hideActiveUser).toHaveBeenCalledOnce();
	});
});

describe('createSimpleXAdapter — issueRenewal', () => {
	it('returns a fresh Upactor when the same user is still active', async () => {
		const { client } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		const renewed = await adapter.issueRenewal(identity!, undefined);
		expect(renewed).not.toBeNull();
		expect(renewed?.id).toBe(identity?.id);
	});

	it('returns null when no user is active', async () => {
		const { client, mock } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		mock.currentUser.mockResolvedValueOnce(null);
		const renewed = await adapter.issueRenewal(identity!, undefined);
		expect(renewed).toBeNull();
	});

	it('returns null when the freshly-read user has a different agentUserId (id rotation refused)', async () => {
		// SimpleX-substrate-specific behaviour: diverges from upact-supabase, which
		// always renews the cookie holder. SimpleX surfaces id rotation as renewal
		// refusal, which is more honest for a 'reauth' substrate where id stability
		// is part of the contract.
		const sequence = vi
			.fn()
			.mockResolvedValueOnce(makeUser({ agentUserId: 'before' }))
			.mockResolvedValueOnce(makeUser({ agentUserId: 'after' }));
		const { client } = makeClient({ currentUser: sequence });
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		const renewed = await adapter.issueRenewal(identity!, undefined);
		expect(renewed).toBeNull();
	});

	it('returns null when currentUser rejects with a DaemonError (does not throw)', async () => {
		// issueRenewal's contract per §6.4 permits null for any failure; the
		// operation is best-effort and must not throw substrate errors.
		const sequence = vi
			.fn()
			.mockResolvedValueOnce(makeUser())
			.mockRejectedValueOnce({ kind: 'unreachable' } as DaemonError);
		const { client } = makeClient({ currentUser: sequence });
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		const renewed = await adapter.issueRenewal(identity!, undefined);
		expect(renewed).toBeNull();
	});

	it('ignores the evidence argument — secret material does not leak through the result', async () => {
		const { client } = makeClient();
		const adapter = createSimpleXAdapter(client);
		const identity = await adapter.currentUpactor(fakeRequest);
		const sentinel = 'SECRET-EVIDENCE-VALUE-MUST-NOT-APPEAR';
		const renewed = await adapter.issueRenewal(identity!, {
			arbitrary: sentinel,
		});
		expect(renewed?.id).toBe(identity?.id);
		// Negative control: the ignored evidence MUST NOT appear anywhere
		// in the renewed identity. Without this assertion the evidence-
		// ignored claim has no teeth — the test passes if renewal works
		// regardless of what happens with the argument.
		const json = JSON.stringify(renewed);
		expect(json).not.toContain(sentinel);
	});
});

describe('createSimpleXAdapter — substrate constraints', () => {
	it('two adapters against one client share state (single-profile-loaded daemon)', async () => {
		// Documents the failure mode: applications must not run two
		// createSimpleXAdapter instances against one daemon. The mocked client
		// stands in for the daemon; the second authenticate stomps the first's
		// state because both calls update the same mock's resolution.
		const userOne = makeUser({
			agentUserId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
		});
		const userTwo = makeUser({
			agentUserId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
		});
		const setActiveUser = vi
			.fn()
			.mockResolvedValueOnce(userOne)
			.mockResolvedValueOnce(userTwo);
		const currentUser = vi
			.fn()
			.mockResolvedValueOnce(userOne)
			.mockResolvedValueOnce(userTwo);
		const { client } = makeClient({ setActiveUser, currentUser });

		const adapterA = createSimpleXAdapter(client);
		const adapterB = createSimpleXAdapter(client);

		await adapterA.authenticate({ kind: 'load-profile', userId: 1 });
		await adapterB.authenticate({ kind: 'load-profile', userId: 2 });

		const idAfterFirst = await adapterA.currentUpactor(fakeRequest);
		const idAfterSecond = await adapterB.currentUpactor(fakeRequest);

		expect(idAfterFirst?.id).not.toBe(idAfterSecond?.id);
	});
});
