import { json } from '@sveltejs/kit';
import { haGetStates } from "$lib/server/ha";

export async function GET() {
    const data = await haGetStates();
    return json(data);
}