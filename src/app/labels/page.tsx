import type { Metadata } from "next";
import { getBackendInfo, listDrawersWithItems } from "@/lib/inventory-repo";
import { LabelsClient } from "@/components/LabelsClient";
import type { DrawerWithItems } from "@/types/inventory";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Printable QR Labels — USAR 85 Inventory",
  description:
    "Generate and print scannable QR code labels for every drawer in your inventory.",
};

export default async function LabelsPage() {
  const backend = getBackendInfo();
  let drawers: DrawerWithItems[] = [];
  try {
    drawers = await listDrawersWithItems();
  } catch {
    drawers = [];
  }

  return <LabelsClient drawers={drawers} backendMode={backend.mode} />;
}
