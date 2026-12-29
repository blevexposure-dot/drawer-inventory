import { NextResponse } from "next/server";
import { uploadInventoryPhoto } from "@/lib/inventory-repo";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "items");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach an image file under the 'file' field." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await uploadInventoryPhoto({
      buffer,
      contentType: file.type,
      originalName: file.name,
      folder,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Photo upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
