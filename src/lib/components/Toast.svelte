<script lang="ts">
	import { toasts, removeToast } from '$lib/stores/toast';
</script>

<div class="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
	{#each $toasts as toast (toast.id)}
		<div
			class={[
				'rounded-xl px-4 py-3 shadow-lg backdrop-blur-sm transition-all',
				'flex items-center gap-3 min-w-[300px]',
				toast.type === 'error'
					? 'bg-red-500/90 text-white'
					: toast.type === 'success'
						? 'bg-emerald-500/90 text-white'
						: 'bg-zinc-800/90 text-white dark:bg-zinc-100/90 dark:text-zinc-900'
			].join(' ')}
		>
			<div class="flex-1 text-sm font-medium">{toast.message}</div>
			<button
				class="p-1 hover:bg-white/20 rounded transition"
				on:click={() => removeToast(toast.id)}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M6 18L18 6M6 6l12 12"
					/>
				</svg>
			</button>
		</div>
	{/each}
</div>
