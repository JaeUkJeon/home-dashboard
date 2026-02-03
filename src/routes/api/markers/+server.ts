import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

const DATA_DIR = path.join(process.cwd(), 'data');
const MARKERS_FILE = path.join(DATA_DIR, 'markers.json');

// Ensure data directory exists
async function ensureDataDir() {
	if (!existsSync(DATA_DIR)) {
		await mkdir(DATA_DIR, { recursive: true });
	}
}

// GET - Load markers
export const GET: RequestHandler = async () => {
	try {
		await ensureDataDir();

		if (!existsSync(MARKERS_FILE)) {
			return json({});
		}

		const data = await readFile(MARKERS_FILE, 'utf-8');
		const markers = JSON.parse(data);

		return json(markers);
	} catch (error) {
		console.error('Failed to load markers:', error);
		return json({}, { status: 500 });
	}
};

// POST - Save markers
export const POST: RequestHandler = async ({ request }) => {
	try {
		await ensureDataDir();

		const markers = await request.json();

		await writeFile(MARKERS_FILE, JSON.stringify(markers, null, 2), 'utf-8');

		return json({ success: true });
	} catch (error) {
		console.error('Failed to save markers:', error);
		return json({ success: false, error: 'Failed to save markers' }, { status: 500 });
	}
};
