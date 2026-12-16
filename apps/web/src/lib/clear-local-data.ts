import { IndexedDBAdapter } from "@versado/storage";

/**
 * Removes what a deleted account left in this browser: offline decks and progress, cached API
 * answers, the push subscription and per-user flags. Language and theme stay, since they
 * describe the device. Best effort: the account is already gone, so nothing here may fail it.
 */
export async function clearLocalData(): Promise<void> {
  await Promise.allSettled([
    new IndexedDBAdapter().clear(),
    removeApiCache(),
    removePushSubscription(),
    removeStoredFlags(),
  ]);
}

async function removeApiCache() {
  if ("caches" in window) await caches.delete("api-cache"); // Name set in sw.ts.
}

async function removePushSubscription() {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  await subscription?.unsubscribe();
}

/** Every key the app writes about a person starts with "versado"; some hold the account's ID. */
async function removeStoredFlags() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("versado")) localStorage.removeItem(key);
  }
}
