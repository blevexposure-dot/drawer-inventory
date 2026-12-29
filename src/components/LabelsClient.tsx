"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckSquare, Printer, Square } from "lucide-react";
import type { DrawerWithItems } from "@/types/inventory";
import { buildDrawerUrl, generateQrDataUrl } from "@/lib/qr-utils";
import { SiteHeader } from "@/components/SiteHeader";

interface LabelsClientProps {
  drawers: DrawerWithItems[];
  backendMode: "supabase" | "local";
}

export function LabelsClient({ drawers, backendMode }: LabelsClientProps) {
  const [baseUrl, setBaseUrl] = useState("");
  const [compact, setCompact] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(drawers.map((d) => d.id))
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
    const origin = baseUrl.trim();
    if (!origin) return;

    const buildAll = async () => {
      const entries = await Promise.all(
        drawers.map(async (drawer) => {
          const url = buildDrawerUrl(drawer.code, origin);
          const dataUrl = await generateQrDataUrl(url, 260);
          return [drawer.id, dataUrl] as const;
        })
      );
      if (!cancelled) {
        setQrMap(Object.fromEntries(entries));
      }
    };

    void buildAll();
    return () => {
      cancelled = true;
    };
  }, [drawers, baseUrl]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(drawers.map((d) => d.id)));

  return (
    <div className="page-shell">
      <SiteHeader backendMode={backendMode} />

      <main className="main-container">
        <div className="catalog-hero no-print" style={{ marginBottom: "1.25rem" }}>
          <h1 className="page-title">Printable Drawer QR Labels</h1>
          <p className="page-subtitle">
            Each sticker encodes its public <code>/drawer/[code]</code> URL so
            anyone with a phone camera can scan a drawer and inspect or update
            inventory immediately.
          </p>
        </div>

        <section className="labels-controls no-print">
          <div className="field-group" style={{ flex: "1 1 280px" }}>
            <label className="field-label" htmlFor="label-base-url-input">
              Public App Base URL (encoded in QR codes)
            </label>
            <input
              id="label-base-url-input"
              className="field-input"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://inventory.yourstudio.com"
              style={{ fontFamily: "var(--font-mono-stack)" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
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
              Select All ({drawers.length})
            </button>
            <button
              id="print-labels-btn"
              type="button"
              className="btn btn-accent"
              onClick={() => window.print()}
              disabled={selectedIds.size === 0}
            >
              <Printer size={16} />
              <span>Print {selectedIds.size} Labels</span>
            </button>
          </div>
        </section>

        <section
          className={`label-sheet ${compact ? "compact" : ""}`}
          aria-label="Printable QR label sheet"
        >
          {drawers.map((drawer) => {
            const selected = selectedIds.has(drawer.id);
            const url = buildDrawerUrl(drawer.code, baseUrl);
            const qrSrc = qrMap[drawer.id];

            return (
              <article
                key={drawer.id}
                className={`qr-label-card ${selected ? "" : "excluded"}`}
              >
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt={`QR code for drawer ${drawer.code}`}
                    className="qr-label-img"
                  />
                ) : (
                  <div className="qr-label-img" />
                )}

                <div className="qr-label-info">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                    <Link
                      href={`/drawer/${encodeURIComponent(drawer.code)}`}
                      className="qr-label-code"
                    >
                      {drawer.code}
                    </Link>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon no-print"
                      onClick={() => toggleSelect(drawer.id)}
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
