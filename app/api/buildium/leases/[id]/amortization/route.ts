import { NextResponse } from "next/server";
import { unauthorizedIfNotAdmin } from "@/lib/require-admin-api";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await unauthorizedIfNotAdmin();
  if (unauthorized) return unauthorized;

  const { id } = await params;
  const apiKey = process.env.BUILDIUM_API_KEY;

  try {
    const response = await fetch(`https://api.buildium.com/v1/leases/${id}/chargesandcredits`, {
      headers: {
        "x-buildium-api-key": apiKey || "",
        "Content-Type": "application/json"
      }
    });

    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Error al consultar amortización" }, { status: 500 });
  }
}