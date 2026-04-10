import { json } from '@sveltejs/kit';
import { cookieName, signSession } from '$lib/server/auth';
import { verifyPassword } from '$lib/server/db';

export async function POST({ request, cookies }) {
    const { username, password } = await request.json();

    // Verify user credentials from database
    const user = verifyPassword(username, password);

    if (!user) {
        return json({ ok: false, error: 'Invalid username or password' }, { status: 401 });
    }

    // Create session with user ID and role
    const token = signSession({
        sub: user.id,
        username: user.username,
        role: user.role
    });

    cookies.set(cookieName(), token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7
    });

    return json({ ok: true, user: { id: user.id, username: user.username, role: user.role } });
}