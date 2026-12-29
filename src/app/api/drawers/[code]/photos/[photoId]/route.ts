import { NextResponse } from "next/server";
import { deleteDrawerPhotoLayer } from "@/lib/inventory-repo";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ code: string; photoId: string }>;
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { code, photoId } = await context.params;
    await deleteDrawerPhotoLayer(code, photoId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to remove photo layer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
