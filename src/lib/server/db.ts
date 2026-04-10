import Database from 'better-sqlite3';
import path from 'path';
import { randomUUID } from 'crypto';
import bcrypt from 'bcrypt';
import type { User, UserWithoutPassword, CreateUserInput, UpdateUserInput } from '$lib/types/user';
import { env } from '$env/dynamic/private';

const DB_PATH = path.join(process.cwd(), 'data', 'users.db');
const SALT_ROUNDS = 10;

let db: Database.Database | null = null;

function getDb(): Database.Database {
	if (!db) {
		db = new Database(DB_PATH);
		db.pragma('journal_mode = WAL');
		initializeDatabase();
	}
	return db;
}

function initializeDatabase() {
	if (!db) return;

	// Create users table
	db.exec(`
		CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			role TEXT NOT NULL DEFAULT 'user',
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		);

		CREATE INDEX IF NOT EXISTS idx_username ON users(username);
	`);

	// Create initial admin user from environment variables if no users exist
	const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };

	if (userCount.count === 0) {
		const adminUser = env.PRIVATE_ADMIN_USER || 'admin';
		const adminPass = env.PRIVATE_ADMIN_PASS || 'admin';

		console.log(`Creating initial admin user: ${adminUser}`);
		createUser({
			username: adminUser,
			password: adminPass,
			role: 'admin'
		});
	}
}

export function createUser(input: CreateUserInput): UserWithoutPassword {
	const db = getDb();
	const id = randomUUID();
	const hashedPassword = bcrypt.hashSync(input.password, SALT_ROUNDS);
	const now = Date.now();

	const stmt = db.prepare(`
		INSERT INTO users (id, username, password, role, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
	`);

	stmt.run(id, input.username, hashedPassword, input.role, now, now);

	return {
		id,
		username: input.username,
		role: input.role,
		created_at: now,
		updated_at: now
	};
}

export function getUserById(id: string): UserWithoutPassword | null {
	const db = getDb();
	const stmt = db.prepare('SELECT id, username, role, created_at, updated_at FROM users WHERE id = ?');
	const user = stmt.get(id) as UserWithoutPassword | undefined;
	return user || null;
}

export function getUserByUsername(username: string): User | null {
	const db = getDb();
	const stmt = db.prepare('SELECT * FROM users WHERE username = ?');
	const user = stmt.get(username) as User | undefined;
	return user || null;
}

export function getAllUsers(): UserWithoutPassword[] {
	const db = getDb();
	const stmt = db.prepare('SELECT id, username, role, created_at, updated_at FROM users');
	return stmt.all() as UserWithoutPassword[];
}

export function updateUser(id: string, input: UpdateUserInput): UserWithoutPassword | null {
	const db = getDb();
	const updates: string[] = [];
	const values: any[] = [];

	if (input.username !== undefined) {
		updates.push('username = ?');
		values.push(input.username);
	}

	if (input.password !== undefined) {
		updates.push('password = ?');
		values.push(bcrypt.hashSync(input.password, SALT_ROUNDS));
	}

	if (input.role !== undefined) {
		updates.push('role = ?');
		values.push(input.role);
	}

	if (updates.length === 0) {
		return getUserById(id);
	}

	updates.push('updated_at = ?');
	values.push(Date.now());
	values.push(id);

	const stmt = db.prepare(`
		UPDATE users
		SET ${updates.join(', ')}
		WHERE id = ?
	`);

	stmt.run(...values);
	return getUserById(id);
}

export function deleteUser(id: string): boolean {
	const db = getDb();
	const stmt = db.prepare('DELETE FROM users WHERE id = ?');
	const result = stmt.run(id);
	return result.changes > 0;
}

export function verifyPassword(username: string, password: string): User | null {
	const user = getUserByUsername(username);
	if (!user) return null;

	const isValid = bcrypt.compareSync(password, user.password);
	return isValid ? user : null;
}
