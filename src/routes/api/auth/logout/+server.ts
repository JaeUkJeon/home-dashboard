import { json } from '@sveltejs/kit';
import { cookieName } from '$lib/server/auth';

export async function POST({ cookies }) {
    cookies.set(cookieName(), '', { path: '/', maxAge: 0 });
    return json({ ok: true });
}