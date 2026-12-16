import type { OutboxEntry, PullResponse, PushResponse } from "./types";

/** Sends an authenticated request to the API and returns its JSON, or throws. */
export type SyncRequest = <T>(path: string, options?: RequestInit) => Promise<T>;

export class SyncClient {
  constructor(private readonly request: SyncRequest) {}

  async pull(since: string | null): Promise<PullResponse> {
    const query = since ? `?since=${encodeURIComponent(since)}` : "";
    return this.request<PullResponse>(`/api/sync/pull${query}`);
  }

  async push(changes: OutboxEntry[]): Promise<PushResponse> {
    return this.request<PushResponse>("/api/sync/push", {
      method: "POST",
      body: JSON.stringify({ changes }),
    });
  }
}
