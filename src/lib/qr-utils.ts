import QRCode from "qrcode";

export function buildDrawerUrl(code: string, origin?: string): string {
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const base =
    origin?.trim().replace(/\/+$/, "") ||
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "");
  return base ? `${base}/drawer/${cleanCode}` : `/drawer/${cleanCode}`;
}

export async function generateQrDataUrl(
  text: string,
  width = 320
): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#171717",
      light: "#FFFFFF",
    },
  });
}

/**
 * Extracts a drawer code from a scanned QR payload.
 * Supports full URLs like https://app.example.com/drawer/A-01 or bare codes like A-01.
 */
export function parseScanTarget(payload: string): string | null {
  const trimmed = payload.trim();
  if (!trimmed) return null;

  try {
    const parsedUrl = new URL(trimmed);
    const bayMatch = parsedUrl.pathname.match(/\/bay\/([^/?#]+)/i);
    if (bayMatch?.[1]) {
      return `/bay/${encodeURIComponent(decodeURIComponent(bayMatch[1]).toLowerCase())}`;
    }
    const drawerMatch = parsedUrl.pathname.match(/\/drawer\/([^/?#]+)/i);
    if (drawerMatch?.[1]) {
      return `/drawer/${encodeURIComponent(decodeURIComponent(drawerMatch[1]).trim().toUpperCase())}`;
    }
    if (parsedUrl.pathname === "/" || parsedUrl.pathname === "") {
      return "/";
    }
  } catch {
    // Not a full URL — inspect relative path or bare code
  }

  const bayPath = trimmed.match(/\/bay\/([^/?#]+)/i);
  if (bayPath?.[1]) {
    return `/bay/${encodeURIComponent(decodeURIComponent(bayPath[1]).toLowerCase())}`;
  }

  const drawerCode = parseDrawerCodeFromQr(trimmed);
  if (drawerCode) {
    return `/drawer/${encodeURIComponent(drawerCode)}`;
  }

  return null;
}

export function parseDrawerCodeFromQr(payload: string): string | null {
  const trimmed = payload.trim();
  if (!trimmed) return null;

  try {
    const parsedUrl = new URL(trimmed);
    const match = parsedUrl.pathname.match(/\/drawer\/([^/?#]+)/i);
    if (match?.[1]) {
      return decodeURIComponent(match[1]).trim().toUpperCase();
    }
  } catch {
    // Not a full URL — inspect path or bare code
  }

  const pathMatch = trimmed.match(/\/drawer\/([^/?#]+)/i);
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]).trim().toUpperCase();
  }

  const normalized = trimmed.toUpperCase().replace(/\s+/g, "-");
  if (/^[A-Z0-9][A-Z0-9_-]{1,24}$/.test(normalized)) {
    return normalized;
  }

  return null;
}
