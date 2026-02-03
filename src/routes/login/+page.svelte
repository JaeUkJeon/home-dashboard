<script lang="ts">
    import {page} from '$app/stores';

    let username = '';
    let password = '';
    let error: string | null = null;
    let loading = false;

    async function submit() {
        error = null;
        loading = true;
        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            if (!res.ok) throw new Error('invalid');

            window.location.href = $page.url.searchParams.get('next') || '/';
        } catch {
            error = 'Invalid username or password';
        } finally {
            loading = false;
        }
    }
</script>

<main class="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
    <div class="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div class="mb-6 text-center">
            <h1 class="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
                Home Dashboard
            </h1>
            <p class="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                관리자 로그인
            </p>
        </div>

        <div class="space-y-4">
            <div>
                <label for="username" class="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    아이디
                </label>
                <input
                        id="username"
                        class="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm
                 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10
                 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100
                 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
                        placeholder="Admin ID"
                        autocomplete="username"
                        bind:value={username}
                />
            </div>

            <div>
                <label for="password" class="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    비밀번호
                </label>
                <input
                        id="password"
                        type="password"
                        class="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm
                 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10
                 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100
                 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
                        placeholder="Admin Password"
                        autocomplete="current-password"
                        bind:value={password}
                />
            </div>

            {#if error}
                <div class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600 dark:border-red-900/40 dark:bg-red-950 dark:text-red-400">
                    {error}
                </div>
            {/if}

            <button
                    class="mt-2 w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white
               transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60
               dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                    disabled={loading}
                    on:click={submit}
            >
                {#if loading}
                    로그인 중…
                {:else}
                    로그인
                {/if}
            </button>
        </div>

        <div class="mt-6 text-center text-xs text-zinc-400">
            Private Home Assistant Dashboard
        </div>
    </div>
</main>