import WebSocket from 'ws';
import {env} from '$env/dynamic/private';

const HA_URL = env.PRIVATE_HA_URL;
const HA_TOKEN = env.PRIVATE_HA_TOKEN;

function toWsUrl(httpUrl: string) {
    return httpUrl.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + '/api/websocket';
}

type HaWsMessage = any;

export async function connectHaWs() {
    const wsUrl = toWsUrl(HA_URL);
    const ws = new WebSocket(wsUrl, {
        headers: {
            Origin: HA_URL,
        }
    });

    let idCounter = 1;

    const send = (msg: any) => ws.send(JSON.stringify(msg));

    const waitFor = (predicate: (m: HaWsMessage) => boolean) =>
        new Promise<HaWsMessage>((resolve, reject) => {
            const onMessage = (data: WebSocket, _RawData: any) => {
                try {
                    const m = JSON.parse(data.toString());
                    if (predicate(m)) {
                        ws.off('message', onMessage);
                        resolve(m);
                    }
                } catch (e) {

                }
            };
            const onError = (err: any) => {
                ws.off('message', onMessage);
                reject(err);
            };
            ws.on('message', onMessage);
            ws.on('error', onError);
        });

    await waitFor((m) => m.type === 'auth_required' || m.type === 'auth_ok' || m.type === 'auth_invalid');

    send({ type: 'auth', access_token: HA_TOKEN });

    const auth = await waitFor((m) => m.type === 'auth_ok' || m.type === 'auth_invalid');
    if (auth.type === 'auth_invalid') {
        ws.close();
        throw new Error('HA auth invalid');
    }

    async function subscribeEvents(eventType: string) {
        const id = idCounter++;
        send({ id, type: 'subscribe_events', event_type: eventType });
        const res = await waitFor((m) => m.id === id);
        if (!res.success) throw new Error(`Subscribe events failed: ${JSON.stringify(res)}`);
        return id;
    }

    async function callService(domain: string, service: string, data: Record<string, any>) {
        const id = idCounter++;
        send({ id, type: 'call_service', domain, service, service_data: data || {}});
        return await waitFor((m) => m.id === id);
    }

    async function requestResult(type: string, payload: Record<string, any> = {}) {
        const id = idCounter++;
        send({ id, type, ...payload });
        const res = await waitFor((m) => m.id === id);
        if (!res?.success) throw new Error(`${type} failed: ${JSON.stringify(res)}`);
        return res.result;
    }

    return { ws, subscribeEvents, callService, requestResult };
}