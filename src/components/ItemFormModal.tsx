"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, Layers, Link2, Plus, Trash2, X } from "lucide-react";
import type {
  DrawerNavSummary,
  InventoryItem,
  ItemCondition,
  ItemPhotoLayer,
  ToolLinkType,
} from "@/types/inventory";
import { notifyLocalPeers } from "@/hooks/useInventorySync";

const CONDITIONS: ItemCondition[] = [
  "New",
  "Good",
  "Worn",
  "Needs Restock",
  "Damaged",
];

const LINK_TYPES: ToolLinkType[] = [
  "Manual",
  "Reorder",
  "Spec Sheet",
  "Video",
  "Warranty",
  "Other",
];

interface EditableLink {
  label: string;
  url: string;
  link_type: ToolLinkType;
}

interface ItemFormModalProps {
  drawerId: string;
  allDrawers?: DrawerNavSummary[];
  initialItem?: InventoryItem | null;
  onClose: () => void;
  onSaved: (item: InventoryItem) => void;
}

export function ItemFormModal({
  drawerId,
  allDrawers,
  initialItem,
  onClose,
  onSaved,
}: ItemFormModalProps) {
  const isEditing = Boolean(initialItem);
  const [targetDrawerId, setTargetDrawerId] = useState(
    initialItem?.drawer_id ?? drawerId
  );
  const [name, setName] = useState(initialItem?.name ?? "");
  const [sku, setSku] = useState(initialItem?.sku ?? "");
  const [category, setCategory] = useState(
    initialItem?.category ?? "Power Tools"
  );
  const [quantity, setQuantity] = useState(String(initialItem?.quantity ?? 1));
  const [unit, setUnit] = useState(initialItem?.unit ?? "pcs");
  const [minQuantity, setMinQuantity] = useState(
    String(initialItem?.min_quantity ?? 1)
  );
  const [condition, setCondition] = useState<ItemCondition>(
    initialItem?.condition ?? "Good"
  );
  const [notes, setNotes] = useState(initialItem?.notes ?? "");
  const [tagsText, setTagsText] = useState(
    initialItem?.tags?.join(", ") ?? ""
  );
  const [photoUrl, setPhotoUrl] = useState(initialItem?.photo_url ?? "");
  const [extraPhotos, setExtraPhotos] = useState<ItemPhotoLayer[]>(
    initialItem?.extra_photos ?? []
  );
  const [extraPhotoLabel, setExtraPhotoLabel] = useState("Layer 2 · Detail");
  const [links, setLinks] = useState<EditableLink[]>(
    initialItem?.links?.map((l) => ({
      label: l.label,
      url: l.url,
      link_type: l.link_type,
    })) ?? []
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const uploadFile = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", "items");
    const res = await fetch("/api/upload", { method: "POST", body: formData });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || "Photo upload failed.");
    }
    return data.url;
  };

  const handlePrimaryPhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const url = await uploadFile(file);
      setPhotoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleExtraPhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const url = await uploadFile(file);
      setExtraPhotos((prev) => [
        ...prev,
        {
          id: `layer-${Date.now()}`,
          label: extraPhotoLabel.trim() || `Layer ${prev.length + 2}`,
          url,
        },
      ]);
      setExtraPhotoLabel(`Layer ${extraPhotos.length + 3} · View`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const addEmptyLink = () => {
    setLinks((prev) => [
      ...prev,
      { label: "", url: "", link_type: "Manual" },
    ]);
  };

  const updateLinkField = (
    index: number,
    field: keyof EditableLink,
    value: string
  ) => {
    setLinks((prev) =>
      prev.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      )
    );
  };

  const removeLink = (index: number) => {
    setLinks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const endpoint = isEditing
        ? `/api/items/${initialItem!.id}`
        : "/api/items";
      const method = isEditing ? "PATCH" : "POST";

      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const validLinks = links.filter(
        (l) => l.label.trim().length > 0 && l.url.trim().length > 0
      );

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drawer_id: targetDrawerId,
          name,
          sku,
          category,
          quantity: Number(quantity) || 0,
          unit,
          min_quantity: Number(minQuantity) || 0,
          condition,
          notes,
          tags,
          photo_url: photoUrl.trim() || null,
          extra_photos: extraPhotos,
          links: validLinks,
        }),
      });
      const data = (await res.json()) as {
        item?: InventoryItem;
        error?: string;
      };
      if (!res.ok || !data.item) {
        throw new Error(data.error || "Failed to save item.");
      }
      notifyLocalPeers();
      onSaved(data.item);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-form-title"
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 640 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="item-form-title" className="modal-title">
            {isEditing ? "Edit Tool / Item" : "Add Tool or Part to Drawer"}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close item form"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="error-banner">{error}</div>}

            <div className="form-grid">
              <div className="field-group full">
                <label className="field-label" htmlFor="item-name-input">
                  Tool / Item Name *
                </label>
                <input
                  id="item-name-input"
                  className="field-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Milwaukee M18 Fuel Impact Wrench"
                  required
                />
              </div>

              {isEditing && allDrawers && allDrawers.length > 1 && (
                <div className="field-group full">
                  <label className="field-label" htmlFor="item-drawer-select">
                    Truck Compartment &amp; Drawer
                  </label>
                  <select
                    id="item-drawer-select"
                    className="field-select"
                    value={targetDrawerId}
                    onChange={(e) => setTargetDrawerId(e.target.value)}
                  >
                    {allDrawers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.zone} · {d.compartment} ({d.name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="field-group">
                <label className="field-label" htmlFor="item-sku-input">
                  Model / Part Number
                </label>
                <input
                  id="item-sku-input"
                  className="field-input"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="e.g. PWR-IMP-20V"
                  style={{ fontFamily: "var(--font-mono-stack)" }}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="item-category-input">
                  Trade / Category
                </label>
                <input
                  id="item-category-input"
                  className="field-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Power Tools, Electrical, Fasteners…"
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="item-qty-input">
                  Quantity
                </label>
                <input
                  id="item-qty-input"
                  type="number"
                  min={0}
                  className="field-input"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="item-unit-input">
                  Unit
                </label>
                <input
                  id="item-unit-input"
                  className="field-input"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="unit, pcs, packs, sets…"
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="item-min-input">
                  Low-Stock Alert Threshold
                </label>
                <input
                  id="item-min-input"
                  type="number"
                  min={0}
                  className="field-input"
                  value={minQuantity}
                  onChange={(e) => setMinQuantity(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="item-condition-select">
                  Condition
                </label>
                <select
                  id="item-condition-select"
                  className="field-select"
                  value={condition}
                  onChange={(e) =>
                    setCondition(e.target.value as ItemCondition)
                  }
                >
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group full">
                <label className="field-label" htmlFor="item-tags-input">
                  Tags (comma-separated, e.g. layer-2, vde, 20v)
                </label>
                <input
                  id="item-tags-input"
                  className="field-input"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="layer-1, cordless, calibrated"
                />
              </div>

              <div className="field-group full">
                <label className="field-label" htmlFor="item-notes-input">
                  Notes
                </label>
                <textarea
                  id="item-notes-input"
                  className="field-textarea"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Which tray layer it sits in, torque specs, calibration date…"
                />
              </div>

              {/* Associated Tool Links Editor */}
              <div className="field-group full">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                  }}
                >
                  <span
                    className="field-label"
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                  >
                    <Link2 size={14} />
                    Associated Tool Links (Manuals, Reorder Pages, Spec Sheets, Videos)
                  </span>
                  <button
                    id="add-tool-link-btn"
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={addEmptyLink}
                  >
                    <Plus size={13} />
                    <span>Add Link</span>
                  </button>
                </div>

                {links.length === 0 ? (
                  <div
                    style={{
                      padding: "0.65rem 0.75rem",
                      borderRadius: "var(--radius-sm)",
                      border: "1px dashed var(--border-strong)",
                      fontSize: "0.8rem",
                      color: "var(--ink-muted)",
                    }}
                  >
                    No links attached yet. Click &quot;Add Link&quot; to attach a PDF
                    manual, supplier reorder URL, wiring video, or warranty page.
                  </div>
                ) : (
                  <div className="link-editor-list">
                    {links.map((link, idx) => (
                      <div key={idx} className="link-editor-row">
                        <select
                          className="field-select"
                          value={link.link_type}
                          onChange={(e) =>
                            updateLinkField(idx, "link_type", e.target.value)
                          }
                          aria-label={`Link ${idx + 1} type`}
                        >
                          {LINK_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <input
                          className="field-input"
                          value={link.label}
                          onChange={(e) =>
                            updateLinkField(idx, "label", e.target.value)
                          }
                          placeholder="Label (e.g. Owner Manual)"
                          aria-label={`Link ${idx + 1} label`}
                        />
                        <input
                          className="field-input"
                          value={link.url}
                          onChange={(e) =>
                            updateLinkField(idx, "url", e.target.value)
                          }
                          placeholder="https://..."
                          aria-label={`Link ${idx + 1} URL`}
                        />
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-icon"
                          onClick={() => removeLink(idx)}
                          aria-label={`Remove link ${idx + 1}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Primary + Multi-Layer Tool Photos */}
              <div className="field-group full">
                <span
                  className="field-label"
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                >
                  <Layers size={14} />
                  Tool Photos (Primary + Extra Layer / Spec Plate Views)
                </span>
                <div className="photo-dropzone">
                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt="Item primary preview"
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
                        {uploading ? "Uploading…" : "Primary Photo"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePrimaryPhotoSelect}
                        style={{ display: "none" }}
                        disabled={uploading}
                      />
                    </label>
                    <input
                      className="field-input"
                      style={{ marginTop: "0.45rem", fontSize: "0.78rem" }}
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      placeholder="Primary cloud photo URL…"
                    />

                    <div
                      style={{
                        display: "flex",
                        gap: "0.45rem",
                        marginTop: "0.65rem",
                        flexWrap: "wrap",
                        alignItems: "center",
                      }}
                    >
                      <input
                        className="field-input"
                        style={{ flex: "1 1 130px", fontSize: "0.78rem" }}
                        value={extraPhotoLabel}
                        onChange={(e) => setExtraPhotoLabel(e.target.value)}
                        placeholder="Extra layer label…"
                      />
                      <label
                        className="btn btn-secondary btn-sm"
                        style={{ cursor: "pointer" }}
                      >
                        <Plus size={13} />
                        <span>Add Extra Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleExtraPhotoSelect}
                          style={{ display: "none" }}
                          disabled={uploading}
                        />
                      </label>
                    </div>

                    {extraPhotos.length > 0 && (
                      <div className="extra-photos-grid">
                        {extraPhotos.map((p) => (
                          <div key={p.id} className="extra-photo-chip">
                            <img src={p.url} alt={p.label} />
                            <span>{p.label}</span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              style={{ width: 24, height: 24, padding: 0 }}
                              onClick={() =>
                                setExtraPhotos((prev) =>
                                  prev.filter((item) => item.id !== p.id)
                                )
                              }
                              aria-label={`Remove photo ${p.label}`}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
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
              id="item-form-submit"
              type="submit"
              className="btn btn-primary"
              disabled={saving || uploading}
            >
              {saving
                ? "Saving…"
                : isEditing
                  ? "Save Tool"
                  : "Add to Drawer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
