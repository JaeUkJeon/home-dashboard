import { json, type RequestHandler } from '@sveltejs/kit';
import { createUser, getAllUsers, deleteUser, updateUser } from '$lib/server/db';
import type { CreateUserInput } from '$lib/types/user';

// GET /api/users - List all users
export const GET: RequestHandler = async ({ locals }) => {
	// Only admins can list users
	if (!locals.user || locals.role !== 'admin') {
		return new Response('Forbidden', { status: 403 });
	}

	const users = getAllUsers();
	return json(users);
};

// POST /api/users - Create new user
export const POST: RequestHandler = async ({ request, locals }) => {
	// Only admins can create users
	if (!locals.user || locals.role !== 'admin') {
		return new Response('Forbidden', { status: 403 });
	}

	try {
		const input: CreateUserInput = await request.json();

		// Validate input
		if (!input.username || !input.password) {
			return json({ error: 'Username and password are required' }, { status: 400 });
		}

		if (input.username.length < 3) {
			return json({ error: 'Username must be at least 3 characters' }, { status: 400 });
		}

		if (input.password.length < 6) {
			return json({ error: 'Password must be at least 6 characters' }, { status: 400 });
		}

		const user = createUser(input);
		return json(user, { status: 201 });
	} catch (err: any) {
		if (err.message?.includes('UNIQUE constraint failed')) {
			return json({ error: 'Username already exists' }, { status: 409 });
		}
		console.error('Failed to create user:', err);
		return json({ error: 'Failed to create user' }, { status: 500 });
	}
};

// PATCH /api/users/:id - Update user
export const PATCH: RequestHandler = async ({ request, locals }) => {
	if (!locals.user || locals.role !== 'admin') {
		return new Response('Forbidden', { status: 403 });
	}

	try {
		const { id, ...input } = await request.json();

		if (!id) {
			return json({ error: 'User ID is required' }, { status: 400 });
		}

		const user = updateUser(id, input);

		if (!user) {
			return json({ error: 'User not found' }, { status: 404 });
		}

		return json(user);
	} catch (err: any) {
		if (err.message?.includes('UNIQUE constraint failed')) {
			return json({ error: 'Username already exists' }, { status: 409 });
		}
		console.error('Failed to update user:', err);
		return json({ error: 'Failed to update user' }, { status: 500 });
	}
};

// DELETE /api/users/:id - Delete user
export const DELETE: RequestHandler = async ({ request, locals }) => {
	if (!locals.user || locals.role !== 'admin') {
		return new Response('Forbidden', { status: 403 });
	}

	try {
		const { id } = await request.json();

		if (!id) {
			return json({ error: 'User ID is required' }, { status: 400 });
		}

		const success = deleteUser(id);

		if (!success) {
			return json({ error: 'User not found' }, { status: 404 });
		}

		return json({ success: true });
	} catch (err) {
		console.error('Failed to delete user:', err);
		return json({ error: 'Failed to delete user' }, { status: 500 });
	}
};
