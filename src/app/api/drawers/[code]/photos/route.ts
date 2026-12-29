import { NextResponse } from "next/server";
import { addDrawerPhotoLayer } from "@/lib/inventory-repo";
import type { CreateDrawerPhotoInput } from "@/types/inventory";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ code: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const body = (await request.json()) as CreateDrawerPhotoInput;
    const photo = await addDrawerPhotoLayer(code, body);
    return NextResponse.json({ photo }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add photo layer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
