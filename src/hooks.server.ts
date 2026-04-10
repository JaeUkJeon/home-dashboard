import type { Handle } from '@sveltejs/kit';
import { cookieName, verifySession } from '$lib/server/auth';
import { validateEnv } from '$lib/server/env-validation';

// Validate environment variables on startup (only at runtime, not during build)
if (import.meta.env.SSR !== false) {
	try {
		validateEnv();
	} catch (err) {
		console.error(err);
		if (process.env.NODE_ENV === 'production') {
			process.exit(1);
		}
	}
}

export const handle: Handle = async ({ event, resolve }) => {
    const path = event.url.pathname;

    const open = path.startsWith('/login') || path.startsWith('/api/auth') || path.startsWith('/favicon');

    if (!open) {
        const token = event.cookies.get(cookieName());
        const session = token ? verifySession(token) : null;

        if (!session) {
            if (path.startsWith('/api/')) {
                return new Response('Unauthorized', { status: 401 });
            }

            const next = encodeURIComponent(path + event.url.search);
            return new Response(null, {
                status: 302,
                headers: { Location: `/login?next=${next}` }
            });
        }

        event.locals.user = session.sub;
        event.locals.username = session.username;
        event.locals.role = session.role;
    }

    return resolve(event);
}

declare global {
    namespace App {
        interface Locals {
            user?: string; // user ID
            username?: string;
            role?: 'admin' | 'user';
        }
    }
}