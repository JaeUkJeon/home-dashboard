import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { cookieName, signSession } from '$lib/server/auth';

export async function POST({ request, cookies }) {
    const { username, password } = await request.json();

    if (username !== env.PRIVATE_ADMIN_USER || password !== env.PRIVATE_ADMIN_PASS) {
        return json({ ok: false }, { status: 401 });
    }

    const token = signSession({ sub: username });

    cookies.set(cookieName(), token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7
    });

    return json({ ok: true });
}