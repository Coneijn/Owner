import { NextResponse } from "next/server";
import { unauthorizedIfNotAdmin } from "@/lib/require-admin-api";

export async function GET() {
  const unauthorized = await unauthorizedIfNotAdmin();
  if (unauthorized) return unauthorized;

  const apiKey = process.env.BUILDIUM_API_KEY;

  try {
    // Puedes pasar filtros por query params si Frank los necesita (ej. ?startdate=...)
    const response = await fetch("https://api.buildium.com/v1/payments", {
      headers: {
        "x-buildium-api-key": apiKey || "",
        "Content-Type": "application/json"
      }
    });

    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Error al consultar pagos" }, { status: 500 });
  }
}