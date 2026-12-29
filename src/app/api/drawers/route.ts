import { NextResponse } from "next/server";
import {
  createDrawer,
  getBackendInfo,
  listDrawersWithItems,
  listRecentActivity,
} from "@/lib/inventory-repo";
import type { CreateDrawerInput } from "@/types/inventory";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [drawers, activity] = await Promise.all([
      listDrawersWithItems(),
      listRecentActivity(15),
    ]);
    const backend = getBackendInfo();

    return NextResponse.json({
      drawers,
      activity,
      backend,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load drawers.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateDrawerInput;
    const drawer = await createDrawer(body);
    return NextResponse.json({ drawer }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create drawer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
