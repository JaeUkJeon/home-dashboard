import { connectHaWs } from '$lib/server/ha-ws';
import type { RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async ({ url }) => {
    const entitiesParam = url.searchParams.get('entities') || '';
    const entities = new Set(
        entitiesParam.split(',').map((s) => s.trim()).filter(Boolean)
    );

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
        start: async (controller) => {
            let closed = false;
            let heartbeat: ReturnType<typeof setInterval> | null = null;
            let ha: Awaited<ReturnType<typeof connectHaWs>> | null = null;

            const safeEnqueue = (chunk: string) => {
                if (closed) return;
                try {
                    controller.enqueue(encoder.encode(chunk));
                } catch {
                    closed = true;
                    try { controller.close(); } catch {}
                    try { ha?.ws.close(); } catch {}
                    if (heartbeat) clearInterval(heartbeat);
                }
            };

            const sseSend = (event: string, data: any) => {
                safeEnqueue(`event: ${event}\n`);
                safeEnqueue(`data: ${JSON.stringify(data)}\n\n`);
            };

            const cleanup = () => {
                if (closed) return;
                closed = true;
                if (heartbeat) clearInterval(heartbeat);
                try { ha?.ws.close(); } catch {}
                try { controller.close(); } catch {}
            };

            try {
                heartbeat = setInterval(() => {
                    safeEnqueue(`: ping\n\n`);
                }, 15000);
                ha = await connectHaWs();
                await ha.subscribeEvents('state_changed');

                sseSend('ready', { ok: true });

                const onMessage = (raw: any) => {
                    if (closed) return;
                    try {
                        const msg = JSON.parse(raw.toString());

                        if (msg.type !== 'event') return;
                        if (msg.event?.event_type !== 'state_changed') return;

                        const entityId = msg.event?.data?.entity_id;
                        if (!entityId) return;

                        if (entities.size > 0 && !entities.has(entityId)) return;

                        const newState = msg.event?.data?.new_state;
                        sseSend('state_changed', { entity_id: entityId, state: newState });
                    } catch {

                    }
                };

                ha.ws.on('message', onMessage);

                ha.ws.on('close', () => {
                    cleanup();
                });
            } catch (e: any) {
                sseSend('error', { message: e?.message ?? 'stream error'});
                cleanup();
            }
        },
        cancel: () => {

        }
    });

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive'
        }
    });
};
