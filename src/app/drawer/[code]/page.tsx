import type { Metadata } from "next";
import {
  getBackendInfo,
  getDrawerDetailByCode,
  normalizeDrawerCode,
} from "@/lib/inventory-repo";
import { DrawerViewClient } from "@/components/DrawerViewClient";
import { DrawerNotFoundClient } from "@/components/DrawerNotFoundClient";

export const dynamic = "force-dynamic";

interface DrawerPageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({
  params,
}: DrawerPageProps): Promise<Metadata> {
  const { code } = await params;
  const normalized = normalizeDrawerCode(decodeURIComponent(code));
  const detail = await getDrawerDetailByCode(normalized);

  if (!detail) {
    return {
      title: `Register Drawer ${normalized} — USAR 85 Inventory`,
      description: `Claim and register QR drawer ${normalized} in USAR 85 Inventory.`,
    };
  }

  return {
    title: `${detail.drawer.code} · ${detail.drawer.name} — USAR 85 Inventory`,
    description:
      detail.drawer.description ||
      `Live inventory contents for drawer ${detail.drawer.code} (${detail.drawer.itemCount} items).`,
  };
}

export default async function DrawerPage({ params }: DrawerPageProps) {
  const { code } = await params;
  const normalized = normalizeDrawerCode(decodeURIComponent(code));
  const detail = await getDrawerDetailByCode(normalized);

  if (!detail) {
    const backend = getBackendInfo();
    return (
      <DrawerNotFoundClient
        requestedCode={normalized || code.toUpperCase()}
        backendMode={backend.mode}
      />
    );
  }

  return <DrawerViewClient initialData={detail} />;
}
