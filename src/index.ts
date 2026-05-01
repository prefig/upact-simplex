/**
 * @prefig/upact-simplex — SimpleX Chat adapter for upact.
 *
 * License: Apache-2.0 (the adapter package and SimpleXClient interface).
 * Reference SimpleXClient implementations that wrap the AGPL-3 simplex-chat
 * package live in a separate sibling package; this package itself does not
 * propagate AGPL.
 */

export {
	createSimpleXAdapter,
	SubstrateUnavailableError,
	type SimpleXCredential,
} from './adapter.js';

export { userToUpactor, userToIdentity } from './identity-mapper.js';
export { capabilitiesFromUser } from './capabilities.js';

export type {
	SimpleXClient,
	User,
	LocalProfile,
	DaemonError,
} from './client.js';
export { isDaemonError } from './client.js';

export type {
	Upactor,
	UserIdentity, // deprecated alias
	Capability,
	Session,
	AuthError,
	AuthErrorCode,
	IdentityPort,
} from '@prefig/upact';
