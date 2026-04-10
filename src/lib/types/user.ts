export type UserRole = 'admin' | 'user';

export type User = {
	id: string;
	username: string;
	password: string; // bcrypt hash
	role: UserRole;
	created_at: number;
	updated_at: number;
};

export type UserWithoutPassword = Omit<User, 'password'>;

export type CreateUserInput = {
	username: string;
	password: string;
	role: UserRole;
};

export type UpdateUserInput = {
	username?: string;
	password?: string;
	role?: UserRole;
};
