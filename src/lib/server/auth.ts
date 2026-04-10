import jwt from 'jsonwebtoken';
import { env } from '$env/dynamic/private';
import type { UserRole } from '$lib/types/user';

export type SessionPayload = {
	sub: string; // user ID
	username: string;
	role: UserRole;
};

let cachedSecret: string | null = null;

function getSecret(): string {
	if (cachedSecret) return cachedSecret;

	const secret = env.PRIVATE_SESSION_SECRET;

	if (!secret || secret === 'dev_secret_change_me') {
		if (process.env.NODE_ENV === 'production') {
			throw new Error('PRIVATE_SESSION_SECRET must be set in production');
		}
		console.warn('WARNING: Using default session secret. Set PRIVATE_SESSION_SECRET in production.');
		cachedSecret = 'dev_secret_change_me';
		return cachedSecret;
	}

	cachedSecret = secret;
	return secret;
}

export function signSession(payload: SessionPayload) {
	return jwt.sign(payload, getSecret(), { expiresIn: '7d' });
}

export function verifySession(token: string): SessionPayload | null {
	try {
		return jwt.verify(token, getSecret()) as SessionPayload;
	} catch {
		return null;
	}
}

export function cookieName() {
	return env.PRIVATE_SESSION_COOKIE_NAME || 'home_dash_session';
}