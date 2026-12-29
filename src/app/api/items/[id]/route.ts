import { NextResponse } from "next/server";
import { deleteItem, updateItem } from "@/lib/inventory-repo";
import type { UpdateItemInput } from "@/types/inventory";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as UpdateItemInput;
    const item = await updateItem(id, body);
    return NextResponse.json({ item });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update item.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    const deviceLabel = url.searchParams.get("device") || "Web Client";
    await deleteItem(id, deviceLabel);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete item.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
