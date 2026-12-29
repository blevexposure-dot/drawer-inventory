import { NextResponse } from "next/server";
import {
  deleteDrawer,
  getDrawerDetailByCode,
  updateDrawer,
} from "@/lib/inventory-repo";
import type { UpdateDrawerInput } from "@/types/inventory";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ code: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const detail = await getDrawerDetailByCode(code);
    if (!detail) {
      return NextResponse.json(
        { error: `Drawer "${code}" was not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json(detail);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch drawer.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const detail = await getDrawerDetailByCode(code);
    const drawerId = detail ? detail.drawer.id : code;
    const body = (await request.json()) as UpdateDrawerInput;
    const drawer = await updateDrawer(drawerId, body);
    return NextResponse.json({ drawer });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update drawer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const detail = await getDrawerDetailByCode(code);
    const drawerId = detail ? detail.drawer.id : code;
    await deleteDrawer(drawerId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete drawer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
