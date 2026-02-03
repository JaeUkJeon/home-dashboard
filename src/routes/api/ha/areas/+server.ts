import { json } from '@sveltejs/kit';
import { connectHaWs } from '$lib/server/ha-ws';
import { haGetStates } from "$lib/server/ha";

type HAState = { entity_id: string; state: string; attributes: Record<string, any> };

export async function GET() {
    const ha = await connectHaWs();

    try {
        const areas: Array<{ area_id: string, name: string }> = await ha.requestResult('config/area_registry/list');
        const devices: Array<{ id: string, area_id: string }> = await ha.requestResult('config/device_registry/list');
        const entities: Array<{ entity_id: string, device_id: string }> = await ha.requestResult('config/entity_registry/list');

        const states: HAState[] = await haGetStates();

        const areaIdToName = new Map(areas.map((a) => [a.area_id, a.name]));
        const deviceIdToAreaId = new Map(devices.map((d) => [d.id, d.area_id]));
        const entityIdToDeviceId = new Map(entities.map((e) => [e.entity_id, e.device_id]));

        const byAreaName = new Map<string, HAState[]>();
        const unassigned: HAState[] = [];

        for (const s of states) {
            const deviceId = entityIdToDeviceId.get(s.entity_id) ?? null;
            const areaId = deviceId ? (deviceIdToAreaId.get(deviceId) ?? null) : null;
            const areaName = areaId ? (areaIdToName.get(areaId) ?? null) : null;

            if (!areaName) {
                unassigned.push(s);
                continue;
            }

            if (!byAreaName.has(areaName)) byAreaName.set(areaName, []);
            byAreaName.get(areaName)!.push(s);
        }

        const result = Array.from(byAreaName.entries()).map(([name, entities]) => ({
            name,
            entities: entities.sort((a, b) => String(a.attributes?.friendly_name ?? a.entity_id).localeCompare(String(b.attributes?.friendly_name ?? b.entity_id), 'ko'))
        })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));

        return json({
            areas: result,
            unassigned: unassigned.sort((a, b) => a.entity_id.localeCompare(b.entity_id))
        });
    } finally {
        try { ha.ws.close(); } catch {}
    }
}
