import { EventEmitter } from "node:events";

export interface SyncBroadcastEvent {
  type:
    | "drawer_created"
    | "drawer_updated"
    | "drawer_deleted"
    | "item_created"
    | "item_updated"
    | "item_deleted"
    | "photo_uploaded";
  drawerCode?: string;
  drawerId?: string;
  itemId?: string;
  timestamp: string;
}

const globalForSync = globalThis as unknown as {
  __drawerInventorySyncBus?: EventEmitter;
};

export const syncBus: EventEmitter =
  globalForSync.__drawerInventorySyncBus ?? new EventEmitter();

syncBus.setMaxListeners(100);

if (!globalForSync.__drawerInventorySyncBus) {
  globalForSync.__drawerInventorySyncBus = syncBus;
}

export function emitInventoryChange(event: Omit<SyncBroadcastEvent, "timestamp">) {
  const payload: SyncBroadcastEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  syncBus.emit("inventory:change", payload);
}
