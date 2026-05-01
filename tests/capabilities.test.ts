import { describe, it, expect } from 'vitest';
import { capabilitiesFromUser } from '../src/capabilities.js';
import { makeUser } from './fixtures/user.js';

describe('capabilitiesFromUser', () => {
	it('returns an empty capability set for v0.1 (audit-trimmed)', () => {
		const caps = capabilitiesFromUser(makeUser());
		expect(caps.size).toBe(0);
	});

	it('returns an empty capability set regardless of active state', () => {
		const caps = capabilitiesFromUser(makeUser({ activeUser: false }));
		expect(caps.size).toBe(0);
	});

	it('does not declare email/recovery (Supabase-shaped capabilities the substrate does not afford)', () => {
		const caps = capabilitiesFromUser(makeUser());
		// v0.1 capability vocabulary is `'email' | 'recovery'` — SimpleX
		// affords neither. Other substrate affordances (messaging,
		// p2p_matching) are documented in the README but not surfaced
		// through the port until a concrete consumer surfaces them.
		expect(caps.has('email' as never)).toBe(false);
		expect(caps.has('recovery' as never)).toBe(false);
	});
});
