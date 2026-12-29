import type { Metadata } from "next";
import { getBackendInfo, listDrawersWithItems } from "@/lib/inventory-repo";
import { LabelsClient } from "@/components/LabelsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Printable QR Labels — DrawerIndex",
  description:
    "Generate and print scannable QR code labels for every drawer in your inventory.",
};

export default async function LabelsPage() {
  const [drawers, backend] = await Promise.all([
    listDrawersWithItems(),
    Promise.resolve(getBackendInfo()),
  ]);

  return <LabelsClient drawers={drawers} backendMode={backend.mode} />;
}
