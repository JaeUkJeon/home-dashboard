import { json } from '@sveltejs/kit';
import { haGetHistory } from '$lib/server/ha';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
    const entityId = url.searchParams.get('entity_id');
    if (!entityId) {
        return json({ error: 'entity_id is required' }, { status: 400 });
    }

    // Default to last 24 hours
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const startTime = yesterday.toISOString();

    try {
        const history = await haGetHistory(entityId, startTime);
        return json(history);
    } catch (err: any) {
        console.error('Failed to fetch history:', err);
        return json({ error: err.message }, { status: 500 });
    }
};
