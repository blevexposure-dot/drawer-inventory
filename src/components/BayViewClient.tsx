"use client";

import { useCallback, useState, type ChangeEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ImageIcon,
  Layers,
  Plus,
  QrCode,
  ScanLine,
} from "lucide-react";
import {
  buildBayUrl,
  type CompartmentBayGroup,
} from "@/lib/compartment-utils";
import type { DrawerWithItems } from "@/types/inventory";
import { notifyLocalPeers, useInventorySync } from "@/hooks/useInventorySync";
import { SiteHeader } from "@/components/SiteHeader";
import { QrCodeModal } from "@/components/QrCodeModal";
import { DrawerFormModal } from "@/components/DrawerFormModal";
import { generateQrDataUrl } from "@/lib/qr-utils";

interface BayViewClientProps {
  initialBay: CompartmentBayGroup;
  allBays: { slug: string; title: string; count: number }[];
  backendMode: "supabase" | "local";
}

export function BayViewClient({
  initialBay,
  allBays,
  backendMode,
}: BayViewClientProps) {
  const [bay, setBay] = useState<CompartmentBayGroup>(initialBay);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [qrDrawer, setQrDrawer] = useState<DrawerWithItems | null>(null);
  const [showBayQr, setShowBayQr] = useState(false);
  const [bayQrImg, setBayQrImg] = useState("");
  const [bayQrUrl, setBayQrUrl] = useState("");
  const [showAddDrawer, setShowAddDrawer] = useState(false);

  const refreshBay = useCallback(async () => {
    try {
      const res = await fetch("/api/drawers", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { drawers: DrawerWithItems[] };
      const { groupDrawersByBay } = await import("@/lib/compartment-utils");
      const found = groupDrawersByBay(json.drawers).find(
        (b) => b.slug === bay.slug
      );
      if (found) setBay(found);
    } catch {
      // Ignore transient refresh failure
    }
  }, [bay.slug]);

  const syncStatus = useInventorySync({ onChange: refreshBay });

  const openBayQrModal = async () => {
    const url = buildBayUrl(bay.slug);
    setBayQrUrl(url);
    const dataUrl = await generateQrDataUrl(url, 360);
    setBayQrImg(dataUrl);
    setShowBayQr(true);
  };

  const handleUploadBayPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const leadDrawer = bay.drawers[0];
    if (!file || !leadDrawer) return;
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "bays");
      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const uploadJson = (await uploadRes.json()) as { url?: string };
      if (uploadRes.ok && uploadJson.url) {
        await fetch(
          `/api/drawers/${encodeURIComponent(leadDrawer.code)}/photos`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              layer_label: "Compartment Exterior",
              caption: `Full view of ${bay.title}`,
              photo_url: uploadJson.url,
            }),
          }
        );
        notifyLocalPeers();
        await refreshBay();
      }
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="page-shell">
      <SiteHeader syncStatus={syncStatus} backendMode={backendMode} />

      <main className="main-container">
        {/* Bay Switcher Bar */}
        <nav className="cycler-bar" aria-label="Switch truck compartments">
          <Link href="/" className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} />
            <span>All Truck Bays</span>
          </Link>

          <div className="cycler-strip">
            {allBays.map((b) => (
              <Link
                key={b.slug}
                href={`/bay/${encodeURIComponent(b.slug)}`}
                className={`cycler-tab ${b.slug === bay.slug ? "active" : ""}`}
              >
                <span>{b.title}</span>
              </Link>
            ))}
          </div>

          <Link href="/scan" className="btn btn-secondary btn-sm">
            <ScanLine size={14} />
            <span>Scan Drawer</span>
          </Link>
        </nav>

        {/* Compartment Exterior Hero */}
        <section className="drawer-detail-hero">
          <div className="drawer-photo-stage">
            {bay.exteriorPhotoUrl ? (
              <img
                src={bay.exteriorPhotoUrl}
                alt={`Open compartment photo of ${bay.title}`}
              />
            ) : (
              <div className="drawer-card-placeholder">
                <ImageIcon size={28} />
                <span>NO COMPARTMENT PHOTO YET</span>
              </div>
            )}

            <label
              className="btn btn-secondary btn-sm photo-upload-overlay"
              style={{ cursor: "pointer" }}
            >
              <Camera size={14} />
              <span>
                {uploadingPhoto ? "Uploading…" : "Update Bay Photo"}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleUploadBayPhoto}
                style={{ display: "none" }}
                disabled={uploadingPhoto}
              />
            </label>
          </div>

          <div className="drawer-info-pane">
            <div className="drawer-code-row">
              <span className="drawer-code-pill">{bay.zone}</span>
              <span className="drawer-position-meta">
                Compartment Bay Overview
              </span>
            </div>

            <div>
              <h1
                className="page-title"
                style={{ fontSize: "clamp(1.5rem, 2.6vw, 2.05rem)" }}
              >
                {bay.compartment}
              </h1>
              <p className="page-subtitle" style={{ marginTop: "0.35rem" }}>
                Tap any drawer below—or scan that drawer&apos;s individual handle QR
                sticker—to inspect its item photos, stacked layers, notes, and tool
                links.
              </p>
            </div>

            <div className="drawer-detail-metrics">
              <div className="metric-pair">
                <span>Drawers in Bay</span>
                <strong>{bay.drawers.length}</strong>
              </div>
              <div className="metric-pair">
                <span>Total Tools</span>
                <strong>{bay.totalItems}</strong>
              </div>
              <div className="metric-pair">
                <span>Total Units</span>
                <strong>{bay.totalUnits}</strong>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "0.55rem",
                marginTop: "auto",
              }}
            >
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAddDrawer(true)}
              >
                <Plus size={16} />
                <span>Add Drawer to Bay</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={openBayQrModal}
              >
                <QrCode size={16} />
                <span>Bay Door QR Sticker</span>
              </button>
              <Link href="/labels" className="btn btn-secondary">
                <span>Print All Stickers</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Drawers inside this Compartment */}
        <section aria-label="Drawers in this compartment">
          <div className="section-header-row">
            <h2 className="section-heading">
              Drawers in {bay.compartment} ({bay.drawers.length})
            </h2>
          </div>

          <div className="drawer-grid">
            {bay.drawers.map((drawer) => (
              <article key={drawer.id} className="drawer-card">
                <Link
                  href={`/drawer/${encodeURIComponent(drawer.code)}`}
                  className="drawer-card-media"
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
                  {drawer.photo_layers.length > 0 && (
                    <span className="layer-count-tag">
                      <Layers size={12} />
                      <span>
                        {drawer.photo_layers.length}{" "}
                        {drawer.photo_layers.length === 1 ? "layer" : "layers"}
                      </span>
                    </span>
                  )}
                </Link>

                <div className="drawer-card-body">
                  <div className="drawer-card-meta">
                    <span className="zone-label">{drawer.location || "Drawer"}</span>
                    <span>
                      {drawer.itemCount} tools · {drawer.totalQuantity} units
                    </span>
                  </div>

                  <Link href={`/drawer/${encodeURIComponent(drawer.code)}`}>
                    <h3 className="drawer-card-title">{drawer.name}</h3>
                  </Link>

                  {drawer.description && (
                    <p className="drawer-card-desc">{drawer.description}</p>
                  )}

                  <div className="drawer-card-footer">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setQrDrawer(drawer)}
                    >
                      <QrCode size={14} />
                      <span>Drawer QR</span>
                    </button>
                    <Link
                      href={`/drawer/${encodeURIComponent(drawer.code)}`}
                      className="btn btn-primary btn-sm"
                    >
                      <span>Open Drawer</span>
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {qrDrawer && (
        <QrCodeModal
          drawerCode={qrDrawer.code}
          drawerName={qrDrawer.name}
          location={`${qrDrawer.zone} · ${qrDrawer.compartment}`}
          onClose={() => setQrDrawer(null)}
        />
      )}

      {showAddDrawer && (
        <DrawerFormModal
          onClose={() => setShowAddDrawer(false)}
          onSaved={() => {
            setShowAddDrawer(false);
            void refreshBay();
          }}
        />
      )}

      {showBayQr && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowBayQr(false)}
        >
          <div
            className="modal-panel"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title">Bay Door QR · {bay.compartment}</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowBayQr(false)}
              >
                Close
              </button>
            </div>
            <div
              className="modal-body"
              style={{ alignItems: "center", textAlign: "center" }}
            >
              {bayQrImg && (
                <img
                  src={bayQrImg}
                  alt={`QR sticker for ${bay.title}`}
                  width={230}
                  height={230}
                  style={{
                    border: "1px solid var(--border-hairline)",
                    borderRadius: "var(--radius-md)",
                    padding: "0.75rem",
                    background: "#fff",
                  }}
                />
              )}
              <div className="qr-label-name">{bay.title}</div>
              <div className="qr-label-url">{bayQrUrl}</div>
              <a
                href={bayQrImg}
                download={`bay-${bay.slug}-qr.png`}
                className="btn btn-primary btn-sm"
              >
                Download Sticker PNG
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
