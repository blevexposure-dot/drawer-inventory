"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import {
  ArrowRight,
  Camera,
  CameraOff,
  ImageUp,
  QrCode,
  ScanLine,
} from "lucide-react";
import type { DrawerWithItems } from "@/types/inventory";
import { parseDrawerCodeFromQr } from "@/lib/qr-utils";
import { SiteHeader } from "@/components/SiteHeader";

interface QrScannerClientProps {
  drawers: DrawerWithItems[];
  backendMode: "supabase" | "local";
}

export function QrScannerClient({ drawers, backendMode }: QrScannerClientProps) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    "Start your device camera or upload a QR label photo to jump directly to a drawer."
  );
  const [error, setError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleDecodedPayload = (raw: string) => {
    const code = parseDrawerCodeFromQr(raw);
    if (!code) {
      setError(`Scanned QR "${raw}" does not match a valid drawer code or URL.`);
      return;
    }
    stopCamera();
    setStatusMessage(`Detected drawer ${code} — opening…`);
    router.push(`/drawer/${encodeURIComponent(code)}`);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera access is unavailable in this browser context. Use QR image upload or enter a drawer code directly."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setStatusMessage("Align a drawer QR code inside the terracotta frame.");

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(
              imageData.data,
              imageData.width,
              imageData.height,
              { inversionAttempts: "dontInvert" }
            );
            if (decoded?.data) {
              handleDecodedPayload(decoded.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      stopCamera();
      setError(
        err instanceof Error
          ? `Could not access camera: ${err.message}`
          : "Camera permission denied."
      );
    }
  };

  const handleQrImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");
      ctx.drawImage(bitmap, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        setError("No QR code could be decoded from that image.");
        return;
      }
      handleDecodedPayload(decoded.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not read uploaded image."
      );
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    handleDecodedPayload(manualCode);
  };

  return (
    <div className="page-shell">
      <SiteHeader backendMode={backendMode} />

      <main className="main-container">
        <div className="catalog-hero" style={{ marginBottom: "1.5rem" }}>
          <h1 className="page-title">Scan Drawer QR Code</h1>
          <p className="page-subtitle">
            Point your phone or webcam at any printed drawer label to jump
            straight to its live inventory, or decode a QR image file.
          </p>
        </div>

        <div className="scanner-grid">
          <section className="scanner-stage-card">
            <div className="scanner-viewport">
              <video
                ref={videoRef}
                playsInline
                muted
                style={{ display: cameraActive ? "block" : "none" }}
              />
              <canvas ref={canvasRef} style={{ display: "none" }} />

              {cameraActive ? (
                <div className="scanner-reticle" aria-hidden="true">
                  <span className="reticle-corner reticle-tl" />
                  <span className="reticle-corner reticle-tr" />
                  <span className="reticle-corner reticle-bl" />
                  <span className="reticle-corner reticle-br" />
                </div>
              ) : (
                <div className="scanner-empty-state">
                  <ScanLine size={42} color="#d64927" />
                  <strong style={{ fontFamily: "var(--font-display-stack)", fontSize: "1.08rem" }}>
                    Ready to Scan
                  </strong>
                  <span style={{ fontSize: "0.86rem", opacity: 0.78 }}>
                    {statusMessage}
                  </span>
                  <button
                    id="start-camera-btn"
                    type="button"
                    className="btn btn-accent"
                    onClick={startCamera}
                  >
                    <Camera size={16} />
                    <span>Enable Camera</span>
                  </button>
                </div>
              )}
            </div>

            <div className="scanner-controls-bar">
              <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
                {cameraActive ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={stopCamera}
                  >
                    <CameraOff size={15} />
                    <span>Stop Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={startCamera}
                  >
                    <Camera size={15} />
                    <span>Start Camera</span>
                  </button>
                )}

                <label
                  className="btn btn-secondary btn-sm"
                  style={{ cursor: "pointer" }}
                >
                  <ImageUp size={15} />
                  <span>Decode QR Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrImageUpload}
                    style={{ display: "none" }}
                  />
                </label>
              </div>

              <span className="drawer-position-meta">
                Supports full URLs or bare IDs (A-01)
              </span>
            </div>

            {error && (
              <div style={{ padding: "0 1.15rem 1.15rem" }}>
                <div className="error-banner">{error}</div>
              </div>
            )}
          </section>

          <aside className="side-panel-card">
            <div>
              <h2 className="section-heading" style={{ fontSize: "1.05rem" }}>
                Enter Drawer Code Manually
              </h2>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--ink-secondary)" }}>
                Type a drawer QR ID or paste a scanned drawer link to open it
                directly.
              </p>
            </div>

            <form
              onSubmit={handleManualSubmit}
              style={{ display: "flex", gap: "0.5rem" }}
            >
              <input
                id="manual-qr-code-input"
                className="field-input"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. A-01 or /drawer/B-01"
                style={{ fontFamily: "var(--font-mono-stack)" }}
                required
              />
              <button
                id="manual-qr-submit-btn"
                type="submit"
                className="btn btn-primary"
              >
                <span>Open</span>
                <ArrowRight size={15} />
              </button>
            </form>

            <div style={{ borderTop: "1px solid var(--border-hairline)", paddingTop: "1rem" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "0.65rem",
                }}
              >
                <span className="stat-label">Simulate Scan · Quick Jump</span>
                <QrCode size={14} color="var(--ink-muted)" />
              </div>

              <div className="quick-drawer-list">
                {drawers.map((d) => (
                  <Link
                    key={d.id}
                    href={`/drawer/${encodeURIComponent(d.code)}`}
                    className="quick-drawer-row"
                  >
                    <div>
                      <span
                        style={{
                          fontFamily: "var(--font-mono-stack)",
                          fontWeight: 600,
                          marginRight: "0.5rem",
                        }}
                      >
                        {d.code}
                      </span>
                      <span style={{ fontSize: "0.87rem" }}>{d.name}</span>
                    </div>
                    <ArrowRight size={15} color="var(--ink-muted)" />
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
