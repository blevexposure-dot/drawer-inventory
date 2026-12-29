"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckSquare, Download, Printer, Square } from "lucide-react";
import type { DrawerWithItems } from "@/types/inventory";
import { buildDrawerUrl, generateQrDataUrl } from "@/lib/qr-utils";
import { buildBayUrl, groupDrawersByBay } from "@/lib/compartment-utils";
import { SiteHeader } from "@/components/SiteHeader";

interface LabelsClientProps {
  drawers: DrawerWithItems[];
  backendMode: "supabase" | "local";
}

export function LabelsClient({ drawers, backendMode }: LabelsClientProps) {
  const bays = useMemo(() => groupDrawersByBay(drawers), [drawers]);
  const [baseUrl, setBaseUrl] = useState("");
  const [compact, setCompact] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () =>
      new Set([
        "truck-home",
        ...groupDrawersByBay(drawers).map((b) => `bay:${b.slug}`),
        ...drawers.map((d) => `drawer:${d.id}`),
      ])
  );
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      setBaseUrl(
        process.env.NEXT_PUBLIC_APP_URL?.trim() || window.location.origin
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const origin = baseUrl.trim().replace(/\/+$/, "");
    if (!origin) return;

    const buildAll = async () => {
      const pairs: [string, string][] = [];

      pairs.push(["truck-home", await generateQrDataUrl(origin, 280)]);

      for (const bay of bays) {
        const url = buildBayUrl(bay.slug, origin);
        pairs.push([`bay:${bay.slug}`, await generateQrDataUrl(url, 280)]);
      }

      for (const drawer of drawers) {
        const url = buildDrawerUrl(drawer.code, origin);
        pairs.push([`drawer:${drawer.id}`, await generateQrDataUrl(url, 280)]);
      }

      if (!cancelled) {
        setQrMap(Object.fromEntries(pairs));
      }
    };

    void buildAll();
    return () => {
      cancelled = true;
    };
  }, [drawers, bays, baseUrl]);

  const toggleSelect = (key: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(
      new Set([
        "truck-home",
        ...bays.map((b) => `bay:${b.slug}`),
        ...drawers.map((d) => `drawer:${d.id}`),
      ])
    );
  };

  const totalLabels = 1 + bays.length + drawers.length;
  const cleanOrigin = baseUrl.trim().replace(/\/+$/, "");

  return (
    <div className="page-shell">
      <SiteHeader backendMode={backendMode} />

      <main className="main-container">
        <div className="catalog-hero no-print" style={{ marginBottom: "1.25rem" }}>
          <h1 className="page-title">Printable QR Sticker Sheets</h1>
          <p className="page-subtitle">
            Two-level sticker system: stick a <strong>Compartment Door QR</strong>{" "}
            on each truck bay to open a photo with all drawers inside, and stick a{" "}
            <strong>Drawer Handle QR</strong> on each pull-out drawer for item
            photos, layers, and tool links.
          </p>
        </div>

        <section className="labels-controls no-print">
          <div className="field-group" style={{ flex: "1 1 280px" }}>
            <label className="field-label" htmlFor="label-base-url-input">
              Live Public Web Address (encoded into every QR sticker)
            </label>
            <input
              id="label-base-url-input"
              className="field-input"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://drawer-inventory.vercel.app"
              style={{ fontFamily: "var(--font-mono-stack)" }}
            />
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.55rem",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className={`btn btn-sm ${!compact ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setCompact(false)}
            >
              Standard 3×2&quot;
            </button>
            <button
              type="button"
              className={`btn btn-sm ${compact ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setCompact(true)}
            >
              Compact 2×1&quot;
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={selectAll}
            >
              Select All ({totalLabels})
            </button>
            <button
              id="print-labels-btn"
              type="button"
              className="btn btn-accent"
              onClick={() => window.print()}
              disabled={selectedIds.size === 0}
            >
              <Printer size={16} />
              <span>Print {selectedIds.size} Stickers</span>
            </button>
          </div>
        </section>

        {/* LEVEL 1: Truck & Compartment Bay Door Stickers */}
        <div className="section-header-row no-print">
          <h2 className="section-heading">
            Level 1 · Truck &amp; Compartment Door Stickers ({1 + bays.length})
          </h2>
          <span className="drawer-position-meta">
            Scans to the bay photo showing all drawers inside
          </span>
        </div>

        <section
          className={`label-sheet ${compact ? "compact" : ""}`}
          style={{ marginBottom: "2rem" }}
          aria-label="Compartment bay QR stickers"
        >
          {/* Master Truck Sticker */}
          <article
            className={`qr-label-card ${selectedIds.has("truck-home") ? "" : "excluded"}`}
          >
            {qrMap["truck-home"] ? (
              <img
                src={qrMap["truck-home"]}
                alt="QR sticker for full truck inventory"
                className="qr-label-img"
              />
            ) : (
              <div className="qr-label-img" />
            )}

            <div className="qr-label-info">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                }}
              >
                <Link href="/" className="qr-label-code">
                  ALL BAYS
                </Link>
                <div className="no-print" style={{ display: "flex", gap: "0.2rem" }}>
                  {qrMap["truck-home"] && (
                    <a
                      href={qrMap["truck-home"]}
                      download="truck-master-qr.png"
                      className="btn btn-ghost btn-icon"
                      title="Download PNG"
                    >
                      <Download size={14} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => toggleSelect("truck-home")}
                    aria-label="Toggle master truck sticker"
                  >
                    {selectedIds.has("truck-home") ? (
                      <CheckSquare size={16} />
                    ) : (
                      <Square size={16} />
                    )}
                  </button>
                </div>
              </div>
              <div className="qr-label-name">Master Truck Index</div>
              <div className="qr-label-loc">
                All Compartments ({drawers.length} drawers)
              </div>
              <div className="qr-label-url">{cleanOrigin}</div>
            </div>
          </article>

          {/* Individual Compartment Bay Stickers */}
          {bays.map((bay) => {
            const key = `bay:${bay.slug}`;
            const selected = selectedIds.has(key);
            const url = buildBayUrl(bay.slug, cleanOrigin);
            const qrSrc = qrMap[key];

            return (
              <article
                key={key}
                className={`qr-label-card ${selected ? "" : "excluded"}`}
              >
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt={`QR sticker for compartment ${bay.title}`}
                    className="qr-label-img"
                  />
                ) : (
                  <div className="qr-label-img" />
                )}

                <div className="qr-label-info">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.5rem",
                    }}
                  >
                    <Link
                      href={`/bay/${encodeURIComponent(bay.slug)}`}
                      className="qr-label-code"
                      style={{ fontSize: "1.05rem" }}
                    >
                      {bay.zone}
                    </Link>
                    <div className="no-print" style={{ display: "flex", gap: "0.2rem" }}>
                      {qrSrc && (
                        <a
                          href={qrSrc}
                          download={`bay-${bay.slug}-qr.png`}
                          className="btn btn-ghost btn-icon"
                          title="Download PNG"
                        >
                          <Download size={14} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => toggleSelect(key)}
                        aria-label={`Toggle ${bay.title} sticker`}
                      >
                        {selected ? (
                          <CheckSquare size={16} />
                        ) : (
                          <Square size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="qr-label-name">{bay.compartment}</div>
                  <div className="qr-label-loc">
                    Bay Door · {bay.drawers.length}{" "}
                    {bay.drawers.length === 1 ? "drawer" : "drawers"} (
                    {bay.drawers.map((d) => d.code).join(", ")})
                  </div>
                  <div className="qr-label-url">{url}</div>
                </div>
              </article>
            );
          })}
        </section>

        {/* LEVEL 2: Individual Drawer Handle Stickers */}
        <div className="section-header-row no-print">
          <h2 className="section-heading">
            Level 2 · Individual Drawer Handle Stickers ({drawers.length})
          </h2>
          <span className="drawer-position-meta">
            Scans directly to item photos, layers &amp; explanations
          </span>
        </div>

        <section
          className={`label-sheet ${compact ? "compact" : ""}`}
          aria-label="Individual drawer QR stickers"
        >
          {drawers.map((drawer) => {
            const key = `drawer:${drawer.id}`;
            const selected = selectedIds.has(key);
            const url = buildDrawerUrl(drawer.code, cleanOrigin);
            const qrSrc = qrMap[key];

            return (
              <article
                key={key}
                className={`qr-label-card ${selected ? "" : "excluded"}`}
              >
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt={`QR sticker for drawer ${drawer.code}`}
                    className="qr-label-img"
                  />
                ) : (
                  <div className="qr-label-img" />
                )}

                <div className="qr-label-info">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.5rem",
                    }}
                  >
                    <Link
                      href={`/drawer/${encodeURIComponent(drawer.code)}`}
                      className="qr-label-code"
                    >
                      {drawer.code}
                    </Link>
                    <div className="no-print" style={{ display: "flex", gap: "0.2rem" }}>
                      {qrSrc && (
                        <a
                          href={qrSrc}
                          download={`drawer-${drawer.code.toLowerCase()}-qr.png`}
                          className="btn btn-ghost btn-icon"
                          title="Download PNG"
                        >
                          <Download size={14} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => toggleSelect(key)}
                        aria-label={
                          selected
                            ? `Exclude ${drawer.code} from print`
                            : `Include ${drawer.code} in print`
                        }
                      >
                        {selected ? (
                          <CheckSquare size={16} />
                        ) : (
                          <Square size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="qr-label-name">{drawer.name}</div>
                  <div className="qr-label-loc">
                    {drawer.zone} · {drawer.compartment}
                    {drawer.location ? ` · ${drawer.location}` : ""}
                  </div>
                  <div className="qr-label-url">{url}</div>
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
