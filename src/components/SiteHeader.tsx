"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, Printer, QrCode, ScanLine } from "lucide-react";
import type { SyncStatus } from "@/hooks/useInventorySync";

interface SiteHeaderProps {
  syncStatus?: SyncStatus;
  backendMode?: "supabase" | "local";
}

export function SiteHeader({ syncStatus, backendMode }: SiteHeaderProps) {
  const pathname = usePathname();
  const mode = syncStatus?.mode ?? backendMode ?? "local";
  const isLive = syncStatus ? syncStatus.connected : true;

  return (
    <header className="site-header no-print">
      <div className="site-header-inner">
        <Link href="/" className="brand-link" id="nav-brand-home">
          <span className="brand-mark" aria-hidden="true">
            <Box size={16} strokeWidth={2.2} />
          </span>
          <span>USAR 85 Inventory</span>
        </Link>

        <nav className="header-nav" aria-label="Primary navigation">
          <Link
            href="/"
            id="nav-catalog-link"
            className={`nav-link ${pathname === "/" ? "active" : ""}`}
          >
            <Box size={15} />
            <span>Catalog</span>
          </Link>
          <Link
            href="/scan"
            id="nav-scan-link"
            className={`nav-link ${pathname === "/scan" ? "active" : ""}`}
          >
            <ScanLine size={15} />
            <span>Scan QR</span>
          </Link>
          <Link
            href="/labels"
            id="nav-labels-link"
            className={`nav-link ${pathname === "/labels" ? "active" : ""}`}
          >
            <Printer size={15} />
            <span>QR Labels</span>
          </Link>
        </nav>

        <div className="header-right">
          <div
            className="sync-badge"
            title={
              mode === "supabase"
                ? "Synced via Supabase Realtime Postgres Changes"
                : "Synced locally via SSE + BroadcastChannel. Add Supabase env vars for cloud multi-device sync."
            }
          >
            <span
              className={`sync-dot ${isLive ? "live" : "reconnecting"}`}
              aria-hidden="true"
            />
            <span>
              {mode === "supabase" ? "Supabase Realtime" : "Local Sync"}
            </span>
            {syncStatus && syncStatus.activePeers > 1 && (
              <span className="sync-label-full">
                · {syncStatus.activePeers} devices
              </span>
            )}
          </div>
          <Link
            href="/scan"
            id="header-quick-scan-btn"
            className="btn btn-accent btn-sm"
          >
            <QrCode size={15} />
            <span>Scan</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
