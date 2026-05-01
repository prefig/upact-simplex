import { describe, it, expect } from 'vitest';
import { capabilitiesFromUser } from '../src/capabilities.js';
import { makeUser } from './fixtures/user.js';

describe('capabilitiesFromUser', () => {
	it('returns messaging and p2p_matching for an active user', () => {
		const caps = capabilitiesFromUser(makeUser());
		expect(caps.has('messaging')).toBe(true);
		expect(caps.has('p2p_matching')).toBe(true);
		expect(caps.size).toBe(2);
	});

	it('returns an empty set when the user is not active', () => {
		const caps = capabilitiesFromUser(makeUser({ activeUser: false }));
		expect(caps.size).toBe(0);
	});

	it('does not surface unrelated capabilities for an active user', () => {
		const caps = capabilitiesFromUser(makeUser());
		expect(caps.has('email')).toBe(false);
		expect(caps.has('recovery')).toBe(false);
		expect(caps.has('push')).toBe(false);
		expect(caps.has('webauthn')).toBe(false);
		expect(caps.has('presence_renewal')).toBe(false);
		expect(caps.has('threshold_attestation')).toBe(false);
	});

	it('does not surface unrelated capabilities for an inactive user', () => {
		const caps = capabilitiesFromUser(makeUser({ activeUser: false }));
		expect(caps.has('messaging')).toBe(false);
		expect(caps.has('p2p_matching')).toBe(false);
		expect(caps.has('email')).toBe(false);
		expect(caps.has('recovery')).toBe(false);
	});
});
