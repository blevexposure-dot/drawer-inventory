import type { Metadata } from "next";
import { getBackendInfo, listDrawersWithItems } from "@/lib/inventory-repo";
import { QrScannerClient } from "@/components/QrScannerClient";
import type { DrawerWithItems } from "@/types/inventory";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Scan Drawer QR — USAR 85 Inventory",
  description:
    "Scan a physical drawer QR label using your camera or upload a QR image to jump straight to that drawer's live inventory.",
};

export default async function ScanPage() {
  const backend = getBackendInfo();
  let drawers: DrawerWithItems[] = [];
  try {
    drawers = await listDrawersWithItems();
  } catch {
    drawers = [];
  }

  return <QrScannerClient drawers={drawers} backendMode={backend.mode} />;
}
