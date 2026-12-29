"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  ImageIcon,
  Layers,
  Minus,
  Plus,
  QrCode,
  ScanLine,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { DrawerDetailPayload, InventoryItem } from "@/types/inventory";
import { notifyLocalPeers, useInventorySync } from "@/hooks/useInventorySync";
import { SiteHeader } from "@/components/SiteHeader";
import { QrCodeModal } from "@/components/QrCodeModal";
import { DrawerFormModal } from "@/components/DrawerFormModal";
import { ItemFormModal } from "@/components/ItemFormModal";

interface DrawerViewClientProps {
  initialData: DrawerDetailPayload;
}

interface LightboxPhoto {
  url: string;
  label: string;
  caption?: string;
}

export function DrawerViewClient({ initialData }: DrawerViewClientProps) {
  const router = useRouter();
  const [data, setData] = useState<DrawerDetailPayload>(initialData);
  const [activeLayerIdx, setActiveLayerIdx] = useState(0);
  const [itemFilter, setItemFilter] = useState("");
  const [showQrModal, setShowQrModal] = useState(false);
  const [showEditDrawer, setShowEditDrawer] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [showAddLayerModal, setShowAddLayerModal] = useState(false);
  const [layerLabelInput, setLayerLabelInput] = useState("");
  const [layerCaptionInput, setLayerCaptionInput] = useState("");
  const [layerPhotoUrlInput, setLayerPhotoUrlInput] = useState("");
  const [layerUploading, setLayerUploading] = useState(false);
  const [layerSaving, setLayerSaving] = useState(false);
  const [layerError, setLayerError] = useState<string | null>(null);

  const [lightbox, setLightbox] = useState<{
    photos: LightboxPhoto[];
    index: number;
    heading: string;
  } | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const { drawer, prevCode, nextCode, position, totalDrawers, allDrawers } = data;
  const photoLayers = drawer.photo_layers ?? [];
  const safeLayerIdx =
    photoLayers.length > 0
      ? Math.min(activeLayerIdx, photoLayers.length - 1)
      : 0;
  const activeLayer = photoLayers[safeLayerIdx] ?? null;

  const refreshDrawer = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/drawers/${encodeURIComponent(data.drawer.code)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const fresh = (await res.json()) as DrawerDetailPayload;
      setData(fresh);
    } catch {
      // Ignore transient network errors
    }
  }, [data.drawer.code]);

  const syncStatus = useInventorySync({
    onChange: refreshDrawer,
    drawerCode: drawer.code,
  });

  // Reset active layer when switching drawers
  useEffect(() => {
    setActiveLayerIdx(0);
  }, [drawer.code]);

  // Keyboard arrow shortcuts for effortless cycling through truck drawers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        showQrModal ||
        showEditDrawer ||
        showAddItem ||
        editingItem ||
        showAddLayerModal ||
        lightbox
      ) {
        if (e.key === "Escape") {
          setShowQrModal(false);
          setShowEditDrawer(false);
          setShowAddItem(false);
          setEditingItem(null);
          setShowAddLayerModal(false);
          setLightbox(null);
        }
        return;
      }
      if (e.key === "ArrowLeft" && prevCode) {
        router.push(`/drawer/${encodeURIComponent(prevCode)}`);
      } else if (e.key === "ArrowRight" && nextCode) {
        router.push(`/drawer/${encodeURIComponent(nextCode)}`);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    prevCode,
    nextCode,
    router,
    showQrModal,
    showEditDrawer,
    showAddItem,
    editingItem,
    showAddLayerModal,
    lightbox,
  ]);

  const filteredItems = useMemo(() => {
    const q = itemFilter.trim().toLowerCase();
    if (!q) return drawer.items;
    return drawer.items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.links.some((l) => l.label.toLowerCase().includes(q))
    );
  }, [drawer.items, itemFilter]);

  const handleAdjustQuantity = async (item: InventoryItem, delta: number) => {
    const nextQty = Math.max(0, item.quantity + delta);
    if (nextQty === item.quantity) return;

    setBusyItemId(item.id);
    setData((prev) => ({
      ...prev,
      drawer: {
        ...prev.drawer,
        items: prev.drawer.items.map((i) =>
          i.id === item.id ? { ...i, quantity: nextQty } : i
        ),
        totalQuantity: prev.drawer.totalQuantity + (nextQty - item.quantity),
      },
    }));

    try {
      await fetch(`/api/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: nextQty }),
      });
      notifyLocalPeers();
      await refreshDrawer();
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    if (!window.confirm(`Remove "${item.name}" from drawer ${drawer.code}?`)) {
      return;
    }
    setBusyItemId(item.id);
    try {
      await fetch(`/api/items/${item.id}`, { method: "DELETE" });
      notifyLocalPeers();
      await refreshDrawer();
    } finally {
      setBusyItemId(null);
    }
  };

  const openAddLayerModal = () => {
    setLayerLabelInput(`Layer ${photoLayers.length + 1} · Tray View`);
    setLayerCaptionInput("");
    setLayerPhotoUrlInput("");
    setLayerError(null);
    setShowAddLayerModal(true);
  };

  const handleLayerPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLayerError(null);
    setLayerUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "drawers");
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Upload failed.");
      }
      setLayerPhotoUrlInput(json.url);
    } catch (err) {
      setLayerError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setLayerUploading(false);
    }
  };

  const handleSaveLayer = async (e: FormEvent) => {
    e.preventDefault();
    setLayerError(null);
    setLayerSaving(true);
    try {
      const res = await fetch(
        `/api/drawers/${encodeURIComponent(drawer.code)}/photos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            layer_label: layerLabelInput,
            caption: layerCaptionInput,
            photo_url: layerPhotoUrlInput,
          }),
        }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Could not add photo layer.");
      }
      setShowAddLayerModal(false);
      notifyLocalPeers();
      await refreshDrawer();
      setActiveLayerIdx(photoLayers.length);
    } catch (err) {
      setLayerError(
        err instanceof Error ? err.message : "Could not save photo layer."
      );
    } finally {
      setLayerSaving(false);
    }
  };

  const handleDeleteActiveLayer = async () => {
    if (!activeLayer || activeLayer.id.startsWith("cover-")) return;
    if (
      !window.confirm(`Remove photo layer "${activeLayer.layer_label}"?`)
    ) {
      return;
    }
    await fetch(
      `/api/drawers/${encodeURIComponent(drawer.code)}/photos/${encodeURIComponent(activeLayer.id)}`,
      { method: "DELETE" }
    );
    notifyLocalPeers();
    setActiveLayerIdx(0);
    await refreshDrawer();
  };

  const handleDeleteDrawer = async () => {
    if (
      !window.confirm(
        `Delete drawer ${drawer.code} (${drawer.name}) and all ${drawer.itemCount} items inside it?`
      )
    ) {
      return;
    }
    await fetch(`/api/drawers/${encodeURIComponent(drawer.code)}`, {
      method: "DELETE",
    });
    notifyLocalPeers();
    router.push("/");
  };

  return (
    <div className="page-shell">
      <SiteHeader syncStatus={syncStatus} backendMode={data.backendMode} />

      <main className="main-container">
        {/* Top Drawer Cycler Bar */}
        <nav className="cycler-bar" aria-label="Cycle through truck drawers">
          <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
            <Link
              href="/"
              className="btn btn-ghost btn-sm"
              title="Back to all truck compartments"
            >
              <ArrowLeft size={15} />
              <span>Truck</span>
            </Link>
            {prevCode && (
              <Link
                id="cycle-prev-drawer"
                href={`/drawer/${encodeURIComponent(prevCode)}`}
                className="btn btn-secondary btn-sm"
                title="Previous drawer (← key)"
              >
                <ChevronLeft size={15} />
                <span>{prevCode}</span>
              </Link>
            )}
          </div>

          <div className="cycler-strip" role="tablist" aria-label="Jump to drawer">
            {allDrawers.map((d) => (
              <Link
                key={d.id}
                href={`/drawer/${encodeURIComponent(d.code)}`}
                className={`cycler-tab ${d.code === drawer.code ? "active" : ""}`}
                aria-current={d.code === drawer.code ? "page" : undefined}
              >
                <span>{d.code}</span>
              </Link>
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
            {nextCode && (
              <Link
                id="cycle-next-drawer"
                href={`/drawer/${encodeURIComponent(nextCode)}`}
                className="btn btn-secondary btn-sm"
                title="Next drawer (→ key)"
              >
                <span>{nextCode}</span>
                <ChevronRight size={15} />
              </Link>
            )}
          </div>
        </nav>

        {/* Drawer Overview Hero with Multi-Layer Photo Stage */}
        <section className="drawer-detail-hero">
          <div className="drawer-photo-column">
            <div className="drawer-photo-canvas">
              {activeLayer ? (
                <img
                  src={activeLayer.photo_url}
                  alt={`${drawer.code} — ${activeLayer.layer_label}`}
                  onClick={() =>
                    setLightbox({
                      heading: `${drawer.code} · ${drawer.name}`,
                      index: safeLayerIdx,
                      photos: photoLayers.map((p) => ({
                        url: p.photo_url,
                        label: p.layer_label,
                        caption: p.caption,
                      })),
                    })
                  }
                />
              ) : (
                <div className="drawer-card-placeholder">
                  <ImageIcon size={28} />
                  <span>NO PHOTO LAYERS YET</span>
                </div>
              )}

              {photoLayers.length > 0 && (
                <span className="layer-count-tag">
                  <Layers size={12} />
                  <span>
                    {safeLayerIdx + 1} / {photoLayers.length}
                  </span>
                </span>
              )}
            </div>

            {/* Interactive Multi-Layer Switcher */}
            <div
              className="photo-layers-strip"
              role="tablist"
              aria-label="Drawer photo layers"
            >
              {photoLayers.map((layer, idx) => (
                <button
                  key={layer.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === safeLayerIdx}
                  className={`layer-pill ${idx === safeLayerIdx ? "active" : ""}`}
                  onClick={() => setActiveLayerIdx(idx)}
                >
                  <Layers size={12} />
                  <span>{layer.layer_label}</span>
                </button>
              ))}
              <button
                id="add-photo-layer-btn"
                type="button"
                className="layer-pill layer-pill-add"
                onClick={openAddLayerModal}
              >
                <Plus size={12} />
                <span>Add Layer</span>
              </button>
            </div>

            {activeLayer && (
              <div className="layer-caption-bar">
                <span>
                  <strong>{activeLayer.layer_label}</strong>
                  {activeLayer.caption ? ` — ${activeLayer.caption}` : ""}
                </span>
                {!activeLayer.id.startsWith("cover-") && (
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-icon"
                    style={{ width: 28, height: 28 }}
                    onClick={handleDeleteActiveLayer}
                    aria-label={`Delete photo layer ${activeLayer.layer_label}`}
                    title="Delete this photo layer"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="drawer-info-pane">
            <div className="drawer-code-row">
              <span className="drawer-code-pill">{drawer.code}</span>
              <span className="drawer-position-meta">
                Drawer {position} of {totalDrawers} · ← / → to cycle
              </span>
            </div>

            <div>
              <h1
                className="page-title"
                style={{ fontSize: "clamp(1.45rem, 2.5vw, 1.95rem)" }}
              >
                {drawer.name}
              </h1>
              <p className="page-subtitle" style={{ marginTop: "0.35rem" }}>
                {drawer.description ||
                  "No description added for this compartment drawer yet."}
              </p>
            </div>

            <div className="drawer-detail-metrics">
              <div className="metric-pair">
                <span>Truck Side</span>
                <strong>{drawer.zone}</strong>
              </div>
              <div className="metric-pair">
                <span>Compartment</span>
                <strong>{drawer.compartment}</strong>
              </div>
              <div className="metric-pair">
                <span>Slot / Layer</span>
                <strong>{drawer.location || "Standard"}</strong>
              </div>
              <div className="metric-pair">
                <span>Tools / Units</span>
                <strong>
                  {drawer.itemCount} / {drawer.totalQuantity}
                </strong>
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
                id="drawer-add-item-btn"
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAddItem(true)}
              >
                <Plus size={16} />
                <span>Add Tool / Part</span>
              </button>
              <button
                id="drawer-show-qr-btn"
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowQrModal(true)}
              >
                <QrCode size={16} />
                <span>QR Label</span>
              </button>
              <Link href="/scan" className="btn btn-secondary">
                <ScanLine size={16} />
                <span>Scan Next</span>
              </Link>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowEditDrawer(true)}
              >
                <Edit3 size={15} />
                <span>Edit</span>
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost"
                onClick={handleDeleteDrawer}
                aria-label="Delete drawer"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* Items List Section */}
        <section aria-label="Tools and items in drawer">
          <div className="section-header-row">
            <h2 className="section-heading">
              Tools &amp; Parts ({filteredItems.length})
            </h2>

            <div
              className="search-box"
              style={{ maxWidth: 340, flex: "1 1 220px" }}
            >
              <Search size={15} className="search-box-icon" />
              <input
                id="drawer-item-search"
                type="search"
                className="search-input"
                value={itemFilter}
                onChange={(e) => setItemFilter(e.target.value)}
                placeholder="Filter tools, SKUs, tags, or links…"
                aria-label="Filter items in drawer"
              />
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="empty-state-box">
              <p style={{ margin: 0, fontWeight: 600 }}>
                {drawer.items.length === 0
                  ? `Drawer ${drawer.code} is currently empty.`
                  : "No tools match your filter."}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowAddItem(true)}
              >
                <Plus size={15} />
                <span>Add First Tool</span>
              </button>
            </div>
          ) : (
            <div className="item-list">
              {filteredItems.map((item) => {
                const isLow =
                  item.condition === "Needs Restock" ||
                  (item.min_quantity > 0 && item.quantity < item.min_quantity);
                const conditionClass = `condition-${item.condition.replace(/\s+/g, "-")}`;

                const itemAllPhotos: LightboxPhoto[] = [
                  ...(item.photo_url
                    ? [{ url: item.photo_url, label: "Primary View" }]
                    : []),
                  ...item.extra_photos.map((p) => ({
                    url: p.url,
                    label: p.label,
                  })),
                ];

                return (
                  <article
                    key={item.id}
                    className={`item-row ${isLow ? "low-stock" : ""}`}
                  >
                    <div className="item-thumb-wrap">
                      <button
                        type="button"
                        className="item-thumb"
                        onClick={() => {
                          if (itemAllPhotos.length > 0) {
                            setLightbox({
                              heading: `${item.name}${item.sku ? ` (${item.sku})` : ""}`,
                              index: 0,
                              photos: itemAllPhotos,
                            });
                          } else {
                            setEditingItem(item);
                          }
                        }}
                        title={
                          itemAllPhotos.length > 0
                            ? `View ${itemAllPhotos.length} photo(s)`
                            : "Attach tool photo"
                        }
                      >
                        {itemAllPhotos[0] ? (
                          <img src={itemAllPhotos[0].url} alt={item.name} />
                        ) : (
                          <Camera size={20} />
                        )}
                      </button>
                      {itemAllPhotos.length > 1 && (
                        <span className="item-photo-count">
                          +{itemAllPhotos.length - 1}
                        </span>
                      )}
                    </div>

                    <div className="item-main">
                      <div className="item-title-line">
                        <h3 className="item-name">{item.name}</h3>
                        {item.sku && <span className="sku-tag">{item.sku}</span>}
                        <span className={`condition-pill ${conditionClass}`}>
                          {item.condition}
                        </span>
                        {isLow && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.25rem",
                              fontSize: "0.74rem",
                              fontWeight: 600,
                              color: "var(--accent-signal)",
                            }}
                          >
                            <AlertTriangle size={13} />
                            Min {item.min_quantity}
                          </span>
                        )}
                      </div>

                      {item.notes && <p className="item-notes">{item.notes}</p>}

                      {item.links.length > 0 && (
                        <div
                          className="tool-links-row"
                          aria-label={`Links for ${item.name}`}
                        >
                          {item.links.map((link) => (
                            <a
                              key={link.id}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="tool-link-chip"
                            >
                              <span className="tool-link-type">
                                {link.link_type}
                              </span>
                              <span>{link.label}</span>
                              <ExternalLink size={12} />
                            </a>
                          ))}
                        </div>
                      )}

                      <div className="item-tags-line">
                        <span>{item.category}</span>
                        {item.tags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    </div>

                    <div className="item-controls">
                      <div
                        className="qty-stepper"
                        aria-label={`Quantity controls for ${item.name}`}
                      >
                        <button
                          type="button"
                          className="qty-btn"
                          onClick={() => handleAdjustQuantity(item, -1)}
                          disabled={item.quantity <= 0 || busyItemId === item.id}
                          aria-label={`Decrease quantity of ${item.name}`}
                        >
                          <Minus size={14} />
                        </button>
                        <div className="qty-readout">
                          <span>{item.quantity}</span>
                          <span className="qty-unit">{item.unit}</span>
                        </div>
                        <button
                          type="button"
                          className="qty-btn"
                          onClick={() => handleAdjustQuantity(item, 1)}
                          disabled={busyItemId === item.id}
                          aria-label={`Increase quantity of ${item.name}`}
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <div style={{ display: "flex", gap: "0.25rem" }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={() => setEditingItem(item)}
                          aria-label={`Edit ${item.name}`}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-icon"
                          onClick={() => handleDeleteItem(item)}
                          disabled={busyItemId === item.id}
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {showQrModal && (
        <QrCodeModal
          drawerCode={drawer.code}
          drawerName={drawer.name}
          location={`${drawer.zone} · ${drawer.compartment}`}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {showEditDrawer && (
        <DrawerFormModal
          initialDrawer={drawer}
          onClose={() => setShowEditDrawer(false)}
          onSaved={(updated) => {
            setShowEditDrawer(false);
            if (updated.code !== drawer.code) {
              router.replace(`/drawer/${encodeURIComponent(updated.code)}`);
            } else {
              void refreshDrawer();
            }
          }}
        />
      )}

      {showAddItem && (
        <ItemFormModal
          drawerId={drawer.id}
          onClose={() => setShowAddItem(false)}
          onSaved={() => {
            setShowAddItem(false);
            void refreshDrawer();
          }}
        />
      )}

      {editingItem && (
        <ItemFormModal
          drawerId={drawer.id}
          allDrawers={allDrawers}
          initialItem={editingItem}
          onClose={() => setEditingItem(null)}
          onSaved={() => {
            setEditingItem(null);
            void refreshDrawer();
          }}
        />
      )}

      {/* Add Photo Layer Modal */}
      {showAddLayerModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-layer-title"
          onClick={() => setShowAddLayerModal(false)}
        >
          <div
            className="modal-panel"
            style={{ maxWidth: 480 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="add-layer-title" className="modal-title">
                Add Photo Layer · {drawer.code}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowAddLayerModal(false)}
                aria-label="Close add photo layer modal"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveLayer}>
              <div className="modal-body">
                {layerError && <div className="error-banner">{layerError}</div>}

                <div className="field-group">
                  <label className="field-label" htmlFor="layer-label-input">
                    Layer Name *
                  </label>
                  <input
                    id="layer-label-input"
                    className="field-input"
                    value={layerLabelInput}
                    onChange={(e) => setLayerLabelInput(e.target.value)}
                    placeholder="e.g. Layer 2 · Under-Tray Foam or Compartment Open"
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="layer-caption-input">
                    Caption / Notes
                  </label>
                  <input
                    id="layer-caption-input"
                    className="field-input"
                    value={layerCaptionInput}
                    onChange={(e) => setLayerCaptionInput(e.target.value)}
                    placeholder="What's visible in this layer?"
                  />
                </div>

                <div className="field-group">
                  <span className="field-label">Layer Photo *</span>
                  <div className="photo-dropzone">
                    {layerPhotoUrlInput && (
                      <img
                        src={layerPhotoUrlInput}
                        alt="New layer preview"
                        className="photo-preview-thumb"
                      />
                    )}
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <label
                        className="btn btn-secondary btn-sm"
                        style={{ cursor: "pointer" }}
                      >
                        <Camera size={14} />
                        <span>
                          {layerUploading
                            ? "Uploading…"
                            : "Snap / Upload Layer Photo"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleLayerPhotoUpload}
                          style={{ display: "none" }}
                          disabled={layerUploading}
                        />
                      </label>
                      <input
                        className="field-input"
                        style={{ marginTop: "0.5rem", fontSize: "0.78rem" }}
                        value={layerPhotoUrlInput}
                        onChange={(e) => setLayerPhotoUrlInput(e.target.value)}
                        placeholder="Or paste cloud image URL…"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddLayerModal(false)}
                >
                  Cancel
                </button>
                <button
                  id="save-photo-layer-btn"
                  type="submit"
                  className="btn btn-primary"
                  disabled={layerSaving || layerUploading}
                >
                  {layerSaving ? "Saving…" : "Save Layer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Photo Lightbox */}
      {lightbox && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
        >
          <div
            className="lightbox-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightbox.photos[lightbox.index].url}
              alt={lightbox.photos[lightbox.index].label}
            />
            <div className="lightbox-caption">
              <div>
                <strong>
                  {lightbox.heading} — {lightbox.photos[lightbox.index].label}
                </strong>
                {lightbox.photos[lightbox.index].caption && (
                  <div style={{ fontSize: "0.8rem", opacity: 0.85, marginTop: "0.15rem" }}>
                    {lightbox.photos[lightbox.index].caption}
                  </div>
                )}
                <div
                  style={{
                    fontFamily: "var(--font-mono-stack)",
                    fontSize: "0.7rem",
                    opacity: 0.65,
                    wordBreak: "break-all",
                    marginTop: "0.2rem",
                  }}
                >
                  {lightbox.photos[lightbox.index].url}
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.4rem", flexShrink: 0 }}>
                {lightbox.photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setLightbox((prev) =>
                          prev
                            ? {
                                ...prev,
                                index:
                                  (prev.index - 1 + prev.photos.length) %
                                  prev.photos.length,
                              }
                            : null
                        )
                      }
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setLightbox((prev) =>
                          prev
                            ? {
                                ...prev,
                                index: (prev.index + 1) % prev.photos.length,
                              }
                            : null
                        )
                      }
                    >
                      <ChevronRight size={14} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setLightbox(null)}
                >
                  <X size={14} />
                  <span>Close</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
