import { env } from '$env/dynamic/private';

export function validateEnv() {
	const errors: string[] = [];

	if (!env.PRIVATE_HA_URL) {
		errors.push('PRIVATE_HA_URL is not set');
	}

	if (!env.PRIVATE_HA_TOKEN) {
		errors.push('PRIVATE_HA_TOKEN is not set');
	}

	if (!env.PRIVATE_SESSION_SECRET && process.env.NODE_ENV === 'production') {
		errors.push('PRIVATE_SESSION_SECRET must be set in production');
	}

	if (errors.length > 0) {
		throw new Error(
			`Environment validation failed:\n${errors.map((e) => `  - ${e}`).join('\n')}`
		);
	}
}
