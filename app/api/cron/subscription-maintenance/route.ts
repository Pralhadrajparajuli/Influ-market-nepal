import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runSubscriptionMaintenance } from "@/lib/subscription-maintenance";

function isAuthorizedCronRequest(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = Buffer.from(authorization);
  const expected = Buffer.from(`Bearer ${secret}`);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized scheduled request." }, { status: 401 });
  }

  try {
    const result = await runSubscriptionMaintenance();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Subscription maintenance failed.", error);
    return NextResponse.json({ error: "Subscription maintenance failed." }, { status: 500 });
  }
}
