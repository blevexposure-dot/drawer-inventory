"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface SyncStatus {
  connected: boolean;
  mode: "supabase" | "local";
  activePeers: number;
  lastSyncAt: string;
}

interface UseInventorySyncOptions {
  onChange: () => void;
  drawerCode?: string;
}

export function useInventorySync({
  onChange,
  drawerCode,
}: UseInventorySyncOptions): SyncStatus {
  const onChangeRef = useRef(onChange);
  const [status, setStatus] = useState<SyncStatus>({
    connected: false,
    mode: "local",
    activePeers: 1,
    lastSyncAt: new Date().toISOString(),
  });

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    // 1. Supabase Realtime mode (Postgres Changes + Presence across all devices)
    if (supabase) {
      const peerId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `peer-${Math.random().toString(36).slice(2)}`;

      const channel = supabase.channel("drawer-inventory-realtime", {
        config: { presence: { key: peerId } },
      });

      const triggerRefresh = () => {
        setStatus((prev) => ({
          ...prev,
          lastSyncAt: new Date().toISOString(),
        }));
        onChangeRef.current();
      };

      channel
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "drawers" },
          triggerRefresh
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "drawer_photos" },
          triggerRefresh
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "items" },
          triggerRefresh
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "item_links" },
          triggerRefresh
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "inventory_activity" },
          triggerRefresh
        )
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState();
          const count = Math.max(1, Object.keys(state).length);
          setStatus((prev) => ({ ...prev, activePeers: count }));
        })
        .subscribe(async (subStatus) => {
          if (subStatus === "SUBSCRIBED") {
            setStatus((prev) => ({
              ...prev,
              connected: true,
              mode: "supabase",
              lastSyncAt: new Date().toISOString(),
            }));
            await channel.track({
              drawerCode: drawerCode ?? "catalog",
              joinedAt: new Date().toISOString(),
            });
          } else if (
            subStatus === "CLOSED" ||
            subStatus === "CHANNEL_ERROR"
          ) {
            setStatus((prev) => ({ ...prev, connected: false }));
          }
        });

      return () => {
        void supabase.removeChannel(channel);
      };
    }

    // 2. Local Sync mode (Server-Sent Events + cross-tab BroadcastChannel)
    let eventSource: EventSource | null = null;
    let broadcast: BroadcastChannel | null = null;

    if (typeof BroadcastChannel !== "undefined") {
      broadcast = new BroadcastChannel("drawer-index-sync");
      broadcast.onmessage = () => {
        setStatus((prev) => ({
          ...prev,
          lastSyncAt: new Date().toISOString(),
        }));
        onChangeRef.current();
      };
    }

    if (typeof EventSource !== "undefined") {
      eventSource = new EventSource("/api/events");

      eventSource.addEventListener("connected", () => {
        setStatus((prev) => ({
          ...prev,
          connected: true,
          mode: "local",
          lastSyncAt: new Date().toISOString(),
        }));
      });

      eventSource.addEventListener("inventory", () => {
        setStatus((prev) => ({
          ...prev,
          connected: true,
          lastSyncAt: new Date().toISOString(),
        }));
        onChangeRef.current();
      });

      eventSource.onerror = () => {
        setStatus((prev) => ({ ...prev, connected: false }));
      };
    }

    return () => {
      eventSource?.close();
      broadcast?.close();
    };
  }, [drawerCode]);

  return status;
}

export function notifyLocalPeers() {
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("drawer-index-sync");
    channel.postMessage({ type: "refresh", ts: Date.now() });
    channel.close();
  }
}
