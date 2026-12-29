import type { Metadata } from "next";
import { getBackendInfo, listDrawersWithItems } from "@/lib/inventory-repo";
import { QrScannerClient } from "@/components/QrScannerClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Scan Drawer QR — DrawerIndex",
  description:
    "Scan a physical drawer QR label using your camera or upload a QR image to jump straight to that drawer's live inventory.",
};

export default async function ScanPage() {
  const [drawers, backend] = await Promise.all([
    listDrawersWithItems(),
    Promise.resolve(getBackendInfo()),
  ]);

  return <QrScannerClient drawers={drawers} backendMode={backend.mode} />;
}
