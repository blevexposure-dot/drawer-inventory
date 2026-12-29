import { NextResponse } from "next/server";
import { createItem } from "@/lib/inventory-repo";
import type { CreateItemInput } from "@/types/inventory";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateItemInput;
    const item = await createItem(body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create item.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
