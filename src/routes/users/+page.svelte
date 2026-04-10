<script lang="ts">
	import { onMount } from 'svelte';
	import { theme } from '$lib/stores/theme';
	import { showToast } from '$lib/stores/toast';
	import Toast from '$lib/components/Toast.svelte';
	import type { UserWithoutPassword } from '$lib/types/user';

	function toggleTheme() {
		theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
	}

	let users: UserWithoutPassword[] = [];
	let loading = true;
	let showModal = false;
	let editingUser: UserWithoutPassword | null = null;

	let formUsername = '';
	let formPassword = '';
	let formRole: 'admin' | 'user' = 'user';

	async function loadUsers() {
		loading = true;
		try {
			const res = await fetch('/api/users');
			if (res.ok) {
				users = await res.json();
			} else if (res.status === 403) {
				showToast('관리자 권한이 필요합니다', 'error');
				window.location.href = '/';
			} else {
				throw new Error('Failed to load users');
			}
		} catch (err) {
			console.error(err);
			showToast('사용자 목록 로드 실패', 'error');
		} finally {
			loading = false;
		}
	}

	function openCreateModal() {
		editingUser = null;
		formUsername = '';
		formPassword = '';
		formRole = 'user';
		showModal = true;
	}

	function openEditModal(user: UserWithoutPassword) {
		editingUser = user;
		formUsername = user.username;
		formPassword = '';
		formRole = user.role;
		showModal = true;
	}

	function closeModal() {
		showModal = false;
		editingUser = null;
		formUsername = '';
		formPassword = '';
		formRole = 'user';
	}

	async function handleSubmit() {
		if (!formUsername.trim()) {
			showToast('사용자 이름을 입력하세요', 'error');
			return;
		}

		if (!editingUser && !formPassword.trim()) {
			showToast('비밀번호를 입력하세요', 'error');
			return;
		}

		try {
			if (editingUser) {
				// Update existing user
				const payload: any = {
					id: editingUser.id,
					username: formUsername,
					role: formRole
				};

				if (formPassword.trim()) {
					payload.password = formPassword;
				}

				const res = await fetch('/api/users', {
					method: 'PATCH',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(payload)
				});

				if (!res.ok) {
					const data = await res.json();
					throw new Error(data.error || 'Failed to update user');
				}

				showToast('사용자 정보가 업데이트되었습니다', 'success');
			} else {
				// Create new user
				const res = await fetch('/api/users', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						username: formUsername,
						password: formPassword,
						role: formRole
					})
				});

				if (!res.ok) {
					const data = await res.json();
					throw new Error(data.error || 'Failed to create user');
				}

				showToast('사용자가 생성되었습니다', 'success');
			}

			closeModal();
			await loadUsers();
		} catch (err: any) {
			console.error(err);
			showToast(err.message || '오류가 발생했습니다', 'error');
		}
	}

	async function deleteUser(user: UserWithoutPassword) {
		if (!confirm(`${user.username} 사용자를 삭제하시겠습니까?`)) {
			return;
		}

		try {
			const res = await fetch('/api/users', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: user.id })
			});

			if (!res.ok) {
				const data = await res.json();
				throw new Error(data.error || 'Failed to delete user');
			}

			showToast('사용자가 삭제되었습니다', 'success');
			await loadUsers();
		} catch (err: any) {
			console.error(err);
			showToast(err.message || '삭제 실패', 'error');
		}
	}

	async function goHome() {
		window.location.href = '/';
	}

	async function logout() {
		await fetch('/api/auth/logout', { method: 'POST' });
		window.location.href = '/login';
	}

	onMount(() => {
		loadUsers();
	});
</script>

<Toast />

<div class="flex min-h-screen flex-col bg-zinc-50 dark:bg-zinc-900">
	<!-- Header -->
	<header class="border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-950">
		<div class="flex items-center justify-between">
			<div class="flex items-center gap-4">
				<button
					on:click={goHome}
					class="rounded-xl border border-zinc-300 bg-white p-2 text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
					aria-label="Go home"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-5 w-5"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M10 19l-7-7m0 0l7-7m-7 7h18"
						/>
					</svg>
				</button>

				<h1 class="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
					사용자 관리
				</h1>
			</div>

			<div class="flex items-center gap-2">
				<button
					on:click={toggleTheme}
					class="rounded-xl border border-zinc-300 bg-white p-2 text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
					aria-label="Toggle theme"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-5 w-5"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						{#if $theme === 'dark'}
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
							/>
						{:else}
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
							/>
						{/if}
					</svg>
				</button>

				<button
					on:click={logout}
					class="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
				>
					로그아웃
				</button>
			</div>
		</div>
	</header>

	<!-- Content -->
	<main class="flex-1 p-6">
		<div class="mx-auto max-w-4xl">
			<div class="mb-6 flex items-center justify-between">
				<h2 class="text-xl font-bold text-zinc-900 dark:text-zinc-100">사용자 목록</h2>
				<button
					on:click={openCreateModal}
					class="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
				>
					+ 사용자 추가
				</button>
			</div>

			{#if loading}
				<div class="text-center text-zinc-500">로딩 중...</div>
			{:else if users.length === 0}
				<div class="text-center text-zinc-500">사용자가 없습니다</div>
			{:else}
				<div class="space-y-3">
					{#each users as user (user.id)}
						<div
							class="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800"
						>
							<div class="flex-1">
								<div class="font-semibold text-zinc-900 dark:text-zinc-100">
									{user.username}
									{#if user.role === 'admin'}
										<span
											class="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300"
										>
											관리자
										</span>
									{/if}
								</div>
								<div class="text-sm text-zinc-500 dark:text-zinc-400">
									생성일: {new Date(user.created_at).toLocaleString('ko-KR')}
								</div>
							</div>

							<div class="flex gap-2">
								<button
									on:click={() => openEditModal(user)}
									class="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
								>
									수정
								</button>
								<button
									on:click={() => deleteUser(user)}
									class="rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-red-500"
								>
									삭제
								</button>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	</main>
</div>

<!-- Modal -->
{#if showModal}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
		on:click={closeModal}
		role="button"
		tabindex="0"
	>
		<div
			class="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
			on:click|stopPropagation
		>
			<h3 class="mb-4 text-xl font-bold text-zinc-900 dark:text-zinc-100">
				{editingUser ? '사용자 수정' : '새 사용자 추가'}
			</h3>

			<div class="space-y-4">
				<div>
					<label class="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
						사용자 이름
					</label>
					<input
						type="text"
						bind:value={formUsername}
						class="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
						placeholder="username"
					/>
				</div>

				<div>
					<label class="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
						비밀번호 {editingUser ? '(변경시에만 입력)' : ''}
					</label>
					<input
						type="password"
						bind:value={formPassword}
						class="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
						placeholder="password"
					/>
				</div>

				<div>
					<label class="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
						역할
					</label>
					<select
						bind:value={formRole}
						class="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
					>
						<option value="user">일반 사용자</option>
						<option value="admin">관리자</option>
					</select>
				</div>

				<div class="flex gap-2 pt-4">
					<button
						on:click={closeModal}
						class="flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
					>
						취소
					</button>
					<button
						on:click={handleSubmit}
						class="flex-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
					>
						{editingUser ? '수정' : '생성'}
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}
