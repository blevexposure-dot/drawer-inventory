"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, ExternalLink, X } from "lucide-react";
import { buildDrawerUrl, generateQrDataUrl } from "@/lib/qr-utils";

interface QrCodeModalProps {
  drawerCode: string;
  drawerName: string;
  location: string;
  onClose: () => void;
}

export function QrCodeModal({
  drawerCode,
  drawerName,
  location,
  onClose,
}: QrCodeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [drawerUrl, setDrawerUrl] = useState<string>("");

  useEffect(() => {
    const url = buildDrawerUrl(drawerCode);
    setDrawerUrl(url);
    void generateQrDataUrl(url, 360).then(setQrDataUrl);
  }, [drawerCode]);

  const handleCopy = async () => {
    if (!drawerUrl) return;
    await navigator.clipboard.writeText(drawerUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `drawer-${drawerCode.toLowerCase()}-qr.png`;
    link.click();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 440 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="qr-modal-title" className="modal-title">
            QR Label · {drawerCode}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close QR code modal"
          >
            <X size={18} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{ alignItems: "center", textAlign: "center" }}
        >
          <div
            style={{
              padding: "1rem",
              background: "#ffffff",
              border: "1px solid var(--border-hairline)",
              borderRadius: "var(--radius-md)",
            }}
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for drawer ${drawerCode}`}
                width={230}
                height={230}
              />
            ) : (
              <div
                style={{
                  width: 230,
                  height: 230,
                  display: "grid",
                  placeItems: "center",
                  color: "var(--ink-muted)",
                }}
              >
                Generating QR…
              </div>
            )}
          </div>

          <div>
            <div className="qr-label-code">{drawerCode}</div>
            <div className="qr-label-name" style={{ marginTop: "0.2rem" }}>
              {drawerName}
            </div>
            {location && <div className="qr-label-loc">{location}</div>}
          </div>

          <div
            style={{
              width: "100%",
              padding: "0.55rem 0.75rem",
              borderRadius: "var(--radius-sm)",
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-hairline)",
              fontFamily: "var(--font-mono-stack)",
              fontSize: "0.75rem",
              wordBreak: "break-all",
              color: "var(--ink-secondary)",
            }}
          >
            {drawerUrl}
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: "space-between" }}>
          <Link
            href={`/drawer/${encodeURIComponent(drawerCode)}`}
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            <ExternalLink size={14} />
            <span>Open View</span>
          </Link>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCopy}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? "Copied" : "Copy URL"}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleDownload}
              disabled={!qrDataUrl}
            >
              <Download size={14} />
              <span>PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
