import { describe, it, expect } from 'vitest';
import { userToIdentity } from '../src/identity-mapper.js';
import { makeUser } from './fixtures/user.js';

describe('userToIdentity', () => {
	it('builds a UserIdentity from a SimpleX User', async () => {
		const user = makeUser();
		const identity = await userToIdentity(user);
		expect(identity.id.length).toBeGreaterThan(0);
		expect(identity.display_hint).toBe('Alice');
		expect(identity.lifecycle.renewable).toBe('reauth');
		expect(identity.capabilities.has('messaging')).toBe(true);
		expect(identity.capabilities.has('p2p_matching')).toBe(true);
	});

	it('omits display_hint when localDisplayName is empty', async () => {
		const identity = await userToIdentity(makeUser({ localDisplayName: '' }));
		expect(identity).not.toHaveProperty('display_hint');
	});

	it('omits display_hint when localDisplayName is whitespace-only', async () => {
		const identity = await userToIdentity(makeUser({ localDisplayName: '   ' }));
		expect(identity).not.toHaveProperty('display_hint');
	});

	it('trims display_hint', async () => {
		const identity = await userToIdentity(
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
			const identity = await userToIdentity(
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
		const identity = await userToIdentity(
			makeUser({ localDisplayName: input }),
		);
		expect(identity.display_hint).toBe(input);
	});

	it('keys: Object.keys(identity) is exactly the four port-defined fields when display_hint set', async () => {
		const identity = await userToIdentity(makeUser());
		expect(Object.keys(identity).sort()).toEqual([
			'capabilities',
			'display_hint',
			'id',
			'lifecycle',
		]);
	});

	it('keys: Object.keys(identity) is exactly three when display_hint absent', async () => {
		const identity = await userToIdentity(
			makeUser({ localDisplayName: '' }),
		);
		expect(Object.keys(identity).sort()).toEqual([
			'capabilities',
			'id',
			'lifecycle',
		]);
	});

	it('lifecycle keys are only issued_at and renewable; no expires_at', async () => {
		const identity = await userToIdentity(makeUser());
		expect(Object.keys(identity.lifecycle).sort()).toEqual([
			'issued_at',
			'renewable',
		]);
		expect(identity.lifecycle).not.toHaveProperty('expires_at');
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
		const identity = await userToIdentity(user);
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
		const identity = await userToIdentity(makeUser({ agentUserId }));
		expect(identity.id).not.toBe(agentUserId);
		expect(identity.id).not.toContain(agentUserId);
		expect(identity.id).toMatch(/^[0-9a-f]+$/);
	});

	it('id is deterministic — same agentUserId yields same id', async () => {
		const a = await userToIdentity(makeUser({ agentUserId: 'fixed-uuid-1' }));
		const b = await userToIdentity(makeUser({ agentUserId: 'fixed-uuid-1' }));
		expect(a.id).toBe(b.id);
	});

	it('id is distinct for distinct agentUserIds', async () => {
		const a = await userToIdentity(makeUser({ agentUserId: 'uuid-a' }));
		const b = await userToIdentity(makeUser({ agentUserId: 'uuid-b' }));
		expect(a.id).not.toBe(b.id);
	});

	it('does not leak fields via direct property access', async () => {
		const identity = (await userToIdentity(makeUser())) as unknown as Record<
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
