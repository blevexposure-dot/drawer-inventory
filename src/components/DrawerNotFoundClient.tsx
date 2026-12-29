"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, QrCode } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { DrawerFormModal } from "@/components/DrawerFormModal";

interface DrawerNotFoundClientProps {
  requestedCode: string;
  backendMode: "supabase" | "local";
}

export function DrawerNotFoundClient({
  requestedCode,
  backendMode,
}: DrawerNotFoundClientProps) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);

  return (
    <div className="page-shell">
      <SiteHeader backendMode={backendMode} />

      <main className="main-container">
        <div className="empty-state-box" style={{ maxWidth: 540, margin: "2.5rem auto" }}>
          <QrCode size={36} color="var(--accent-signal)" />
          <h1 className="page-title" style={{ fontSize: "1.6rem" }}>
            Drawer {requestedCode} isn&apos;t registered yet
          </h1>
          <p className="page-subtitle" style={{ textAlign: "center" }}>
            You scanned or opened <strong>{requestedCode}</strong>. You can claim
            this QR code right now and start adding items to it.
          </p>
          <div style={{ display: "flex", gap: "0.65rem", marginTop: "0.5rem", flexWrap: "wrap", justifyContent: "center" }}>
            <button
              id="claim-drawer-btn"
              type="button"
              className="btn btn-accent"
              onClick={() => setShowCreate(true)}
            >
              <Plus size={16} />
              <span>Create Drawer {requestedCode}</span>
            </button>
            <Link href="/" className="btn btn-secondary">
              <ArrowLeft size={16} />
              <span>Back to Catalog</span>
            </Link>
          </div>
        </div>
      </main>

      {showCreate && (
        <DrawerFormModal
          suggestedCode={requestedCode}
          onClose={() => setShowCreate(false)}
          onSaved={(drawer) => {
            setShowCreate(false);
            router.replace(`/drawer/${encodeURIComponent(drawer.code)}`);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
