import { describe, it, expect } from 'vitest';
import { userToUpactor } from '../src/identity-mapper.js';
import { makeUser } from './fixtures/user.js';

describe('userToUpactor', () => {
	it('builds a Upactor from a SimpleX User', async () => {
		const user = makeUser();
		const identity = await userToUpactor(user);
		expect(identity.id.length).toBeGreaterThan(0);
		expect(identity.display_hint).toBe('Alice');
		// SimpleX adapter declares no capabilities for v0.1 (audit:
		// no current consumer; substrate affordance documented in README).
		expect(identity.capabilities.size).toBe(0);
	});

	it('omits display_hint when localDisplayName is empty', async () => {
		const identity = await userToUpactor(makeUser({ localDisplayName: '' }));
		expect(identity).not.toHaveProperty('display_hint');
	});

	it('omits display_hint when localDisplayName is whitespace-only', async () => {
		const identity = await userToUpactor(makeUser({ localDisplayName: '   ' }));
		expect(identity).not.toHaveProperty('display_hint');
	});

	it('trims display_hint', async () => {
		const identity = await userToUpactor(
			makeUser({ localDisplayName: '  Alice  ' }),
		);
		expect(identity.display_hint).toBe('Alice');
	});

	it.each([
		['me@example.com'],
		['a@b.io'],
		['user.name@example.org'],
		['contact@long.subdomain.example.co.uk'],
	])(
		'rejects email-shaped display_hint per upact §4.2 (%s)',
		async (email) => {
			const identity = await userToUpactor(
				makeUser({ localDisplayName: email }),
			);
			expect(identity).not.toHaveProperty('display_hint');
		},
	);

	it.each([
		['just text'],
		['hello@'],
		['@there'],
		['no.dots@here'],
		['multiple @ at signs'],
	])('passes through near-but-not-email display_hint (%s)', async (input) => {
		const identity = await userToUpactor(
			makeUser({ localDisplayName: input }),
		);
		expect(identity.display_hint).toBe(input);
	});

	it('keys: Object.keys(identity) is exactly the three port-defined fields when display_hint set', async () => {
		const identity = await userToUpactor(makeUser());
		expect(Object.keys(identity).sort()).toEqual([
			'capabilities',
			'display_hint',
			'id',
		]);
	});

	it('keys: Object.keys(identity) is exactly two when display_hint absent', async () => {
		const identity = await userToUpactor(
			makeUser({ localDisplayName: '' }),
		);
		expect(Object.keys(identity).sort()).toEqual(['capabilities', 'id']);
	});

	it('does not include lifecycle (audit-trimmed in v0.1)', async () => {
		const identity = await userToUpactor(makeUser());
		expect(identity).not.toHaveProperty('lifecycle');
	});

	it('JSON.stringify defence-in-depth: substrate fields do not leak', async () => {
		const user = makeUser({
			agentUserId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
			localDisplayName: 'Alice',
			profile: {
				displayName: 'Alice',
				fullName: 'Alice Secretsmith',
				image: 'data:base64-photo-leaked-here',
			},
		});
		const identity = await userToUpactor(user);
		const json = JSON.stringify(identity);
		expect(json).not.toContain('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
		expect(json).not.toContain('Alice Secretsmith');
		expect(json).not.toContain('base64-photo-leaked-here');
		expect(json).not.toContain('agentUserId');
		expect(json).not.toContain('userContactId');
		expect(json).not.toContain('activeOrder');
		expect(json).not.toContain('profile');
		expect(json).not.toContain('activeUser');
	});

	it('id is opaque — not the raw agentUserId', async () => {
		const agentUserId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
		const identity = await userToUpactor(makeUser({ agentUserId }));
		expect(identity.id).not.toBe(agentUserId);
		expect(identity.id).not.toContain(agentUserId);
		expect(identity.id).toMatch(/^[0-9a-f]+$/);
	});

	it('id is deterministic — same agentUserId yields same id', async () => {
		const a = await userToUpactor(makeUser({ agentUserId: 'fixed-uuid-1' }));
		const b = await userToUpactor(makeUser({ agentUserId: 'fixed-uuid-1' }));
		expect(a.id).toBe(b.id);
	});

	it('id is distinct for distinct agentUserIds', async () => {
		const a = await userToUpactor(makeUser({ agentUserId: 'uuid-a' }));
		const b = await userToUpactor(makeUser({ agentUserId: 'uuid-b' }));
		expect(a.id).not.toBe(b.id);
	});

	it('does not leak fields via direct property access', async () => {
		const identity = (await userToUpactor(makeUser())) as unknown as Record<
			string,
			unknown
		>;
		expect(identity['agentUserId']).toBeUndefined();
		expect(identity['userId']).toBeUndefined();
		expect(identity['userContactId']).toBeUndefined();
		expect(identity['profile']).toBeUndefined();
		expect(identity['activeUser']).toBeUndefined();
		expect(identity['activeOrder']).toBeUndefined();
		expect(identity['localDisplayName']).toBeUndefined();
	});
});
