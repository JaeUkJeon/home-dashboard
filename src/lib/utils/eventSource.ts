export class ReconnectingEventSource {
	private es: EventSource | null = null;
	private url: string;
	private reconnectDelay: number = 3000;
	private maxReconnectDelay: number = 30000;
	private reconnectAttempts: number = 0;
	private listeners: Map<string, Set<(event: MessageEvent) => void>> = new Map();
	private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
	private shouldReconnect: boolean = true;
	public onStatusChange?: (status: 'connected' | 'disconnected' | 'reconnecting') => void;

	constructor(url: string) {
		this.url = url;
		this.connect();
	}

	private connect() {
		if (!this.shouldReconnect) return;

		if (this.reconnectAttempts === 0) {
			this.onStatusChange?.('connected');
		} else {
			this.onStatusChange?.('reconnecting');
		}

		this.es = new EventSource(this.url);

		this.es.onopen = () => {
			this.reconnectAttempts = 0;
			this.reconnectDelay = 3000;
			this.onStatusChange?.('connected');
		};

		this.es.onerror = () => {
			this.onStatusChange?.('disconnected');
			this.es?.close();
			this.scheduleReconnect();
		};

		// Re-attach all listeners
		this.listeners.forEach((callbacks, eventType) => {
			callbacks.forEach((callback) => {
				this.es?.addEventListener(eventType, callback);
			});
		});
	}

	private scheduleReconnect() {
		if (!this.shouldReconnect) return;

		this.reconnectTimer = setTimeout(() => {
			this.reconnectAttempts++;
			this.reconnectDelay = Math.min(
				this.reconnectDelay * 1.5,
				this.maxReconnectDelay
			);
			this.connect();
		}, this.reconnectDelay);
	}

	addEventListener(eventType: string, callback: (event: MessageEvent) => void) {
		if (!this.listeners.has(eventType)) {
			this.listeners.set(eventType, new Set());
		}
		this.listeners.get(eventType)!.add(callback);
		this.es?.addEventListener(eventType, callback);
	}

	removeEventListener(eventType: string, callback: (event: MessageEvent) => void) {
		this.listeners.get(eventType)?.delete(callback);
		this.es?.removeEventListener(eventType, callback);
	}

	close() {
		this.shouldReconnect = false;
		if (this.reconnectTimer) {
			clearTimeout(this.reconnectTimer);
		}
		this.es?.close();
		this.listeners.clear();
	}
}
