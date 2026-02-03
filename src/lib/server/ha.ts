import { env } from '$env/dynamic/private';

const HA_URL = env.PRIVATE_HA_URL;
const HA_TOKEN = env.PRIVATE_HA_TOKEN;

function headers() {
    return {
        Authorization: `Bearer ${HA_TOKEN}`,
        'Content-Type': 'application/json',
    };
}

export async function haGetStates() {
    const res = await fetch(`${HA_URL}/api/states`, {
        headers: headers(),
        cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HA states failed: ${res.status}`);
    return res.json();
}

export async function haCallService(domain: string, service: string, data: Record<string, any>) {
    const res = await fetch(`${HA_URL}/api/services/${domain}/${service}`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(data ?? {}),
    });
    if (!res.ok) throw new Error(`HA call service failed: ${res.status}`);
    return res.json();
}

export async function haGetHistory(entityId: string, startTime: string) {
    const res = await fetch(`${HA_URL}/api/history/period/${startTime}?filter_entity_id=${entityId}`, {
        headers: headers(),
        cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HA history failed: ${res.status}`);
    return res.json();
}