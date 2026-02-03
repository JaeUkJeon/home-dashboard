import { json } from '@sveltejs/kit';
import { haCallService } from "$lib/server/ha";

export async function POST({ request }) {
    const { domain, service, data } = await request.json();

    if (!domain || !service) {
        return json({ ok: false, error: 'domain and service are required' }, { status: 400 });
    }

    const result = await haCallService(domain, service, data || {});
    return json({ ok: true, result });
}