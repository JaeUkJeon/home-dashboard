import jwt from 'jsonwebtoken';
import { env } from '$env/dynamic/private';

export type SessionPayload = { sub: string };

function getSecret(): string {
	const secret = env.PRIVATE_SESSION_SECRET;

	if (!secret || secret === 'dev_secret_change_me') {
		if (process.env.NODE_ENV === 'production') {
			throw new Error('PRIVATE_SESSION_SECRET must be set in production');
		}
		console.warn('WARNING: Using default session secret. Set PRIVATE_SESSION_SECRET in production.');
		return 'dev_secret_change_me';
	}

	return secret;
}

const secret = getSecret();

export function signSession(payload: SessionPayload) {
	return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export function verifySession(token: string): SessionPayload | null {
	try {
		return jwt.verify(token, secret) as SessionPayload;
	} catch {
		return null;
	}
}

export function cookieName() {
	return env.PRIVATE_SESSION_COOKIE_NAME || 'home_dash_session';
}