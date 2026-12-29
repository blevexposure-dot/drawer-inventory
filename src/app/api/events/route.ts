import { syncBus, type SyncBroadcastEvent } from "@/lib/sync-bus";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (eventName: string, payload: unknown) => {
        try {
          const chunk = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // Stream already closed
        }
      };

      send("connected", { timestamp: new Date().toISOString() });

      const onInventoryChange = (payload: SyncBroadcastEvent) => {
        send("inventory", payload);
      };

      syncBus.on("inventory:change", onInventoryChange);

      const heartbeat = setInterval(() => {
        send("ping", { timestamp: new Date().toISOString() });
      }, 25_000);

      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        syncBus.off("inventory:change", onInventoryChange);
        try {
          controller.close();
        } catch {
          // Ignore close errors
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
