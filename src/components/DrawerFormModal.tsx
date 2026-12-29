"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { Upload, X } from "lucide-react";
import type { Drawer } from "@/types/inventory";
import { notifyLocalPeers } from "@/hooks/useInventorySync";

const TRUCK_SIDES = [
  "Driver Side",
  "Passenger Side",
  "Rear Bed",
  "Cab / Console",
  "Top Rack",
  "Shop / Base",
];

interface DrawerFormModalProps {
  initialDrawer?: Drawer | null;
  suggestedCode?: string;
  onClose: () => void;
  onSaved: (drawer: Drawer) => void;
}

export function DrawerFormModal({
  initialDrawer,
  suggestedCode,
  onClose,
  onSaved,
}: DrawerFormModalProps) {
  const isEditing = Boolean(initialDrawer);
  const [code, setCode] = useState(
    initialDrawer?.code ?? suggestedCode ?? ""
  );
  const [name, setName] = useState(initialDrawer?.name ?? "");
  const [zone, setZone] = useState(initialDrawer?.zone ?? "Driver Side");
  const [compartment, setCompartment] = useState(
    initialDrawer?.compartment ?? "Bay 1 · Front Vertical"
  );
  const [location, setLocation] = useState(initialDrawer?.location ?? "");
  const [description, setDescription] = useState(
    initialDrawer?.description ?? ""
  );
  const [coverPhotoUrl, setCoverPhotoUrl] = useState<string>(
    initialDrawer?.cover_photo_url ?? ""
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "drawers");
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Upload failed.");
      }
      setCoverPhotoUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const endpoint = isEditing
        ? `/api/drawers/${encodeURIComponent(initialDrawer!.code)}`
        : "/api/drawers";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name,
          zone,
          compartment,
          location,
          description,
          cover_photo_url: coverPhotoUrl.trim() || null,
        }),
      });
      const data = (await res.json()) as { drawer?: Drawer; error?: string };
      if (!res.ok || !data.drawer) {
        throw new Error(data.error || "Could not save drawer.");
      }
      notifyLocalPeers();
      onSaved(data.drawer);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save drawer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-form-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="drawer-form-title" className="modal-title">
            {isEditing
              ? `Edit Drawer ${initialDrawer?.code}`
              : "Add Truck Compartment Drawer"}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close drawer form"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="error-banner">{error}</div>}

            <div className="form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor="drawer-code-input">
                  Drawer QR ID *
                </label>
                <input
                  id="drawer-code-input"
                  className="field-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. DS2-D1"
                  required
                  style={{ fontFamily: "var(--font-mono-stack)" }}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="drawer-zone-input">
                  Truck Side / Section
                </label>
                <input
                  id="drawer-zone-input"
                  list="truck-sides-list"
                  className="field-input"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="Driver Side, Passenger Side, Rear Bed…"
                />
                <datalist id="truck-sides-list">
                  {TRUCK_SIDES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="drawer-compartment-input">
                  Compartment / Bay *
                </label>
                <input
                  id="drawer-compartment-input"
                  className="field-input"
                  value={compartment}
                  onChange={(e) => setCompartment(e.target.value)}
                  placeholder="e.g. Bay 1 · Front Vertical"
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="drawer-location-input">
                  Drawer Position / Slot
                </label>
                <input
                  id="drawer-location-input"
                  className="field-input"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Drawer 1 (Top + Lower Tray)"
                />
              </div>

              <div className="field-group full">
                <label className="field-label" htmlFor="drawer-name-input">
                  Drawer Name / Category *
                </label>
                <input
                  id="drawer-name-input"
                  className="field-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Plumbing Fittings & Press Jaws"
                  required
                />
              </div>

              <div className="field-group full">
                <label className="field-label" htmlFor="drawer-desc-input">
                  Description
                </label>
                <textarea
                  id="drawer-desc-input"
                  className="field-textarea"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Notes on trays, foam layers, or trade tools stored in this compartment…"
                />
              </div>

              <div className="field-group full">
                <span className="field-label">
                  Primary Drawer Photo (add extra layers inside the drawer view)
                </span>
                <div className="photo-dropzone">
                  {coverPhotoUrl && (
                    <img
                      src={coverPhotoUrl}
                      alt="Drawer preview"
                      className="photo-preview-thumb"
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <label
                      className="btn btn-secondary btn-sm"
                      style={{ cursor: "pointer" }}
                    >
                      <Upload size={14} />
                      <span>{uploading ? "Uploading…" : "Snap / Upload Photo"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePhotoSelect}
                        style={{ display: "none" }}
                        disabled={uploading}
                      />
                    </label>
                    <input
                      className="field-input"
                      style={{ marginTop: "0.5rem", fontSize: "0.78rem" }}
                      value={coverPhotoUrl}
                      onChange={(e) => setCoverPhotoUrl(e.target.value)}
                      placeholder="Or paste cloud image URL…"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              id="drawer-form-submit"
              type="submit"
              className="btn btn-primary"
              disabled={saving || uploading}
            >
              {saving
                ? "Saving…"
                : isEditing
                  ? "Save Changes"
                  : "Create Drawer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
