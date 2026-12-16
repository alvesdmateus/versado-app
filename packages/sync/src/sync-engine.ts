import type { SyncClient } from "./sync-client";
import type { SyncStorage } from "./sync-storage";
import type {
  SyncCollection,
  SyncEvent,
  SyncOperation,
  SyncStatus,
} from "./types";

const SYNC_INTERVAL_MS = 30_000; // 30 seconds
/** How often the server may turn a change down before it is dropped. Ratings are never dropped. */
const MAX_RETRIES = 5;
/** The server takes at most this many changes at once. */
const PUSH_BATCH = 100;

type SyncListener = (event: SyncEvent) => void;

export class SyncEngine {
  private status: SyncStatus = "idle";
  private listeners: Set<SyncListener> = new Set();
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private isSyncing = false;

  constructor(
    private readonly storage: SyncStorage,
    private readonly client: SyncClient
  ) {}

  // --- Lifecycle ---

  start(): void {
    // Listen for online/offline events
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.handleOnline);
      window.addEventListener("offline", this.handleOffline);

      if (!navigator.onLine) {
        this.setStatus("offline");
      } else {
        // Initial sync on start
        this.sync().catch(() => {});
      }
    }

    // Periodic sync
    this.syncTimer = setInterval(() => {
      if (navigator.onLine && !this.isSyncing) {
        this.sync().catch(() => {});
      }
    }, SYNC_INTERVAL_MS);
  }

  stop(): void {
    if (typeof window !== "undefined") {
      window.removeEventListener("online", this.handleOnline);
      window.removeEventListener("offline", this.handleOffline);
    }
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }

  // --- Event System ---

  onEvent(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  async getPendingCount(): Promise<number> {
    return this.storage.getOutboxCount();
  }

  // --- Queue Changes ---

  async queueChange(
    collection: SyncCollection,
    entityId: string,
    operation: SyncOperation,
    data: Record<string, unknown>
  ): Promise<void> {
    await this.storage.addToOutbox(collection, entityId, operation, data);
    this.emit();

    // Try immediate sync if online
    if (navigator.onLine && !this.isSyncing) {
      this.sync().catch(() => {});
    }
  }

  // --- Sync Cycle ---

  async sync(): Promise<void> {
    if (this.isSyncing) return;
    if (!navigator.onLine) {
      this.setStatus("offline");
      return;
    }

    this.isSyncing = true;
    this.setStatus("syncing");

    try {
      // 1. Push local changes
      await this.push();

      // 2. Pull remote changes
      await this.pull();

      this.setStatus("idle");
    } catch {
      this.setStatus("error");
    } finally {
      this.isSyncing = false;
    }
  }

  // --- Push ---

  /** Throws when the server cannot be reached; the outbox is then left as it was. */
  private async push(): Promise<void> {
    const outbox = await this.storage.getOutbox();

    for (let start = 0; start < outbox.length; start += PUSH_BATCH) {
      const batch = outbox.slice(start, start + PUSH_BATCH);
      const response = await this.client.push(batch);
      const done: string[] = [];

      for (const result of response.results) {
        const entry = batch.find((e) => e.id === result.outboxId);
        if (!entry) continue;
        const expired = entry.collection !== "card-progress" && entry.retries + 1 >= MAX_RETRIES;
        // On a conflict the server wins: its data comes back with the next pull
        if (result.success || result.conflict || result.rejected || expired) {
          done.push(entry.id);
        } else {
          await this.storage.incrementRetry(entry.id);
        }
      }

      await this.storage.removeFromOutboxMany(done);
      await this.storage.setMetadata({ lastPushedAt: response.serverTime });
    }
  }

  // --- Pull ---

  private async pull(): Promise<void> {
    const meta = await this.storage.getMetadata();

    try {
      const response = await this.client.pull(meta.lastPulledAt);

      // Cache pulled data locally
      await this.storage.cacheDecks(response.decks);
      await this.storage.cacheCards(response.flashcards);
      await this.storage.cacheCardProgress(response.cardProgress);

      // Handle tombstoned entities — remove from local cache
      for (const deck of response.decks) {
        if (deck.tombstone === true) {
          await this.storage.removeCachedEntity("decks", deck.id as string);
        }
      }
      for (const card of response.flashcards) {
        if (card.tombstone === true) {
          await this.storage.removeCachedEntity("flashcards", card.id as string);
        }
      }
      for (const progress of response.cardProgress) {
        if (progress.tombstone === true) {
          await this.storage.removeCachedEntity("card-progress", progress.id as string);
        }
      }

      await this.storage.setMetadata({ lastPulledAt: response.serverTime });
    } catch {
      // Pull failure is non-fatal; will retry next cycle
    }
  }

  // --- Internals ---

  private handleOnline = (): void => {
    this.sync().catch(() => {});
  };

  private handleOffline = (): void => {
    this.setStatus("offline");
  };

  private setStatus(status: SyncStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.emit();
  }

  private async emit(): Promise<void> {
    const pending = await this.storage.getOutboxCount();
    const event: SyncEvent = {
      type:
        this.status === "error"
          ? "sync-error"
          : this.status === "idle"
            ? "sync-complete"
            : "status-change",
      status: this.status,
      pendingChanges: pending,
    };

    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Don't let listener errors break the engine
      }
    }
  }
}
