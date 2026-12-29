"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ImageIcon,
  Layers,
  Link2,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
} from "lucide-react";
import type { ActivityEntry, DrawerWithItems } from "@/types/inventory";
import { useInventorySync } from "@/hooks/useInventorySync";
import { SiteHeader } from "@/components/SiteHeader";
import { QrCodeModal } from "@/components/QrCodeModal";
import { DrawerFormModal } from "@/components/DrawerFormModal";

interface CatalogClientProps {
  initialDrawers: DrawerWithItems[];
  initialActivity: ActivityEntry[];
  backendMode: "supabase" | "local";
  initialError?: string | null;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function CatalogClient({
  initialDrawers,
  initialActivity,
  backendMode,
  initialError,
}: CatalogClientProps) {
  const [drawers, setDrawers] = useState<DrawerWithItems[]>(initialDrawers);
  const [activity, setActivity] = useState<ActivityEntry[]>(initialActivity);
  const [query, setQuery] = useState("");
  const [selectedSide, setSelectedSide] = useState<string>("All");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [qrModalDrawer, setQrModalDrawer] = useState<DrawerWithItems | null>(
    null
  );
  const [showNewDrawerModal, setShowNewDrawerModal] = useState(false);

  const refreshData = useCallback(async () => {
    try {
      const res = await fetch("/api/drawers", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        drawers: DrawerWithItems[];
        activity: ActivityEntry[];
      };
      setDrawers(data.drawers);
      setActivity(data.activity);
    } catch {
      // Keep current snapshot on transient network hiccup
    }
  }, []);

  const syncStatus = useInventorySync({ onChange: refreshData });

  const truckSides = useMemo(() => {
    const unique = Array.from(new Set(drawers.map((d) => d.zone))).sort();
    return ["All", ...unique];
  }, [drawers]);

  const stats = useMemo(() => {
    const totalDrawers = drawers.length;
    const totalTools = drawers.reduce((s, d) => s + d.itemCount, 0);
    const totalPhotoLayers = drawers.reduce(
      (s, d) => s + d.photo_layers.length,
      0
    );
    const totalLinks = drawers.reduce(
      (s, d) => s + d.items.reduce((ls, i) => ls + i.links.length, 0),
      0
    );
    const lowStock = drawers.reduce((s, d) => s + d.lowStockCount, 0);
    return {
      totalDrawers,
      totalTools,
      totalPhotoLayers,
      totalLinks,
      lowStock,
    };
  }, [drawers]);

  const filteredDrawers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return drawers.filter((drawer) => {
      if (selectedSide !== "All" && drawer.zone !== selectedSide) return false;
      if (lowStockOnly && drawer.lowStockCount === 0) return false;
      if (!q) return true;

      const drawerMatch =
        drawer.code.toLowerCase().includes(q) ||
        drawer.name.toLowerCase().includes(q) ||
        drawer.compartment.toLowerCase().includes(q) ||
        drawer.location.toLowerCase().includes(q) ||
        drawer.zone.toLowerCase().includes(q) ||
        drawer.description.toLowerCase().includes(q);

      if (drawerMatch) return true;

      return drawer.items.some(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q)) ||
          item.links.some((l) => l.label.toLowerCase().includes(q))
      );
    });
  }, [drawers, query, selectedSide, lowStockOnly]);

  return (
    <div className="page-shell">
      <SiteHeader syncStatus={syncStatus} backendMode={backendMode} />

      <main className="main-container">
        {initialError && (
          <div className="error-banner" style={{ marginBottom: "1rem" }}>
            <strong>Database connection error:</strong> {initialError}
          </div>
        )}
        <section className="catalog-hero">
          <div className="catalog-hero-row">
            <div>
              <h1 className="page-title">Utility Truck Compartment Index</h1>
              <p className="page-subtitle">
                Scan any compartment drawer QR code to view stacked tray photo
                layers, check tool counts, open manuals or reorder links, and
                cycle across bays from your phone.
              </p>
            </div>

            <div className="hero-actions">
              <Link href="/scan" id="hero-scan-qr-btn" className="btn btn-accent">
                <ScanLine size={16} />
                <span>Scan Drawer QR</span>
              </Link>
              <Link
                href="/labels"
                id="hero-print-labels-btn"
                className="btn btn-secondary"
              >
                <Printer size={16} />
                <span>Print QR Sheet</span>
              </Link>
              <button
                id="hero-new-drawer-btn"
                type="button"
                className="btn btn-primary"
                onClick={() => setShowNewDrawerModal(true)}
              >
                <Plus size={16} />
                <span>New Drawer</span>
              </button>
            </div>
          </div>

          <div className="stats-strip" aria-label="Truck inventory summary">
            <div className="stat-tile">
              <span className="stat-label">Compartment Drawers</span>
              <span className="stat-value">{stats.totalDrawers}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">Tracked Tools &amp; Parts</span>
              <span className="stat-value">{stats.totalTools}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">Photo Layers / Links</span>
              <span className="stat-value">
                {stats.totalPhotoLayers} · {stats.totalLinks}
              </span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">Low Stock Alerts</span>
              <span className={`stat-value ${stats.lowStock > 0 ? "warn" : ""}`}>
                {stats.lowStock}
              </span>
            </div>
          </div>

          <div className="toolbar-panel">
            <div className="search-box">
              <Search size={16} className="search-box-icon" />
              <input
                id="catalog-search-input"
                type="search"
                className="search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search bay, drawer QR ID, tool, SKU, or manual link (e.g. Bay 1, impact, DS1-D1)…"
                aria-label="Search truck compartments and tools"
              />
            </div>

            <div
              className="filter-pills"
              role="group"
              aria-label="Filter by truck side"
            >
              {truckSides.map((side) => (
                <button
                  key={side}
                  type="button"
                  className={`filter-pill ${selectedSide === side ? "active" : ""}`}
                  onClick={() => setSelectedSide(side)}
                >
                  {side}
                </button>
              ))}
              <button
                type="button"
                id="filter-low-stock-btn"
                className={`filter-pill ${lowStockOnly ? "warn-active" : ""}`}
                onClick={() => setLowStockOnly((prev) => !prev)}
              >
                Needs Restock ({stats.lowStock})
              </button>
            </div>
          </div>
        </section>

        {filteredDrawers.length === 0 ? (
          <div className="empty-state-box">
            <p style={{ margin: 0, fontWeight: 600 }}>
              No truck drawers match your current filter.
            </p>
            <p
              style={{
                margin: 0,
                color: "var(--ink-secondary)",
                fontSize: "0.9rem",
              }}
            >
              Try clearing your search query or add a new compartment drawer.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setQuery("");
                setSelectedSide("All");
                setLowStockOnly(false);
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <section className="drawer-grid" aria-label="Truck drawer catalog">
            {filteredDrawers.map((drawer) => {
              const linkCount = drawer.items.reduce(
                (acc, item) => acc + item.links.length,
                0
              );

              return (
                <article key={drawer.id} className="drawer-card">
                  <Link
                    href={`/drawer/${encodeURIComponent(drawer.code)}`}
                    className="drawer-card-media"
                    aria-label={`Open drawer ${drawer.code} ${drawer.name}`}
                  >
                    {drawer.cover_photo_url ? (
                      <img
                        src={drawer.cover_photo_url}
                        alt={`${drawer.code} — ${drawer.name}`}
                      />
                    ) : (
                      <div className="drawer-card-placeholder">
                        <ImageIcon size={24} />
                        <span>NO PHOTO YET</span>
                      </div>
                    )}
                    <span className="drawer-code-tag">{drawer.code}</span>
                    {drawer.lowStockCount > 0 && (
                      <span className="drawer-alert-tag">
                        {drawer.lowStockCount} Low Stock
                      </span>
                    )}
                    {drawer.photo_layers.length > 0 && (
                      <span className="layer-count-tag">
                        <Layers size={12} />
                        <span>
                          {drawer.photo_layers.length}{" "}
                          {drawer.photo_layers.length === 1
                            ? "layer"
                            : "layers"}
                        </span>
                      </span>
                    )}
                  </Link>

                  <div className="drawer-card-body">
                    <div className="drawer-card-meta">
                      <span className="zone-label">{drawer.zone}</span>
                      <span>{drawer.compartment}</span>
                    </div>

                    <Link href={`/drawer/${encodeURIComponent(drawer.code)}`}>
                      <h2 className="drawer-card-title">{drawer.name}</h2>
                    </Link>

                    {drawer.description && (
                      <p className="drawer-card-desc">{drawer.description}</p>
                    )}

                    <div className="drawer-item-preview">
                      {drawer.items.slice(0, 3).map((item) => (
                        <span key={item.id} className="item-chip">
                          {item.name} · {item.quantity}
                        </span>
                      ))}
                      {drawer.items.length > 3 && (
                        <span className="item-chip">
                          +{drawer.items.length - 3} more
                        </span>
                      )}
                      {drawer.items.length === 0 && (
                        <span className="item-chip">Empty compartment</span>
                      )}
                    </div>

                    <div className="drawer-card-footer">
                      <span
                        className="drawer-counts"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.45rem",
                        }}
                      >
                        <span>
                          {drawer.itemCount} tools · {drawer.totalQuantity} units
                        </span>
                        {linkCount > 0 && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.2rem",
                            }}
                          >
                            <Link2 size={12} />
                            {linkCount}
                          </span>
                        )}
                      </span>
                      <div className="drawer-card-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setQrModalDrawer(drawer)}
                          aria-label={`Show QR code for drawer ${drawer.code}`}
                        >
                          <QrCode size={14} />
                          <span>QR</span>
                        </button>
                        <Link
                          href={`/drawer/${encodeURIComponent(drawer.code)}`}
                          className="btn btn-primary btn-sm"
                        >
                          <span>Open</span>
                          <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        <section className="activity-section" aria-label="Live sync activity">
          <div className="section-header-row" style={{ marginBottom: 0 }}>
            <h2
              className="section-heading"
              style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
            >
              <Activity size={18} />
              <span>Multi-Device Sync Feed</span>
            </h2>
            <span className="drawer-position-meta">
              {syncStatus.mode === "supabase"
                ? "Postgres Realtime channel active"
                : "Local SSE stream active"}
            </span>
          </div>

          {activity.length === 0 ? (
            <p
              style={{
                color: "var(--ink-muted)",
                fontSize: "0.875rem",
                marginBottom: 0,
              }}
            >
              Changes made from any phone or desktop will appear here immediately.
            </p>
          ) : (
            <ul className="activity-list">
              {activity.slice(0, 6).map((entry) => (
                <li key={entry.id} className="activity-item">
                  <div className="activity-left">
                    {entry.drawer_code && (
                      <Link
                        href={`/drawer/${encodeURIComponent(entry.drawer_code)}`}
                        className="activity-code"
                      >
                        {entry.drawer_code}
                      </Link>
                    )}
                    <span>{entry.summary}</span>
                  </div>
                  <span className="activity-meta">
                    {entry.device_label} · {formatRelativeTime(entry.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {backendMode === "local" && (
          <aside className="setup-banner">
            <div>
              <strong>Running in Local Sync Mode.</strong> Connect Supabase by
              setting <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
              <code>.env.local</code>, running migrations{" "}
              <code>001_inventory_schema.sql</code> and{" "}
              <code>002_utility_truck_layers_and_links.sql</code>, and deploying
              to an HTTPS URL for iPhone Safari access.
            </div>
          </aside>
        )}
      </main>

      {qrModalDrawer && (
        <QrCodeModal
          drawerCode={qrModalDrawer.code}
          drawerName={qrModalDrawer.name}
          location={`${qrModalDrawer.zone} · ${qrModalDrawer.compartment}`}
          onClose={() => setQrModalDrawer(null)}
        />
      )}

      {showNewDrawerModal && (
        <DrawerFormModal
          onClose={() => setShowNewDrawerModal(false)}
          onSaved={() => {
            setShowNewDrawerModal(false);
            void refreshData();
          }}
        />
      )}
    </div>
  );
}
