import { NextResponse } from "next/server";
import { z } from "zod";
import { processEsewaPayment } from "@/lib/billing";
import { decodeEsewaCallback } from "@/lib/esewa";
import { sendPendingNotificationEmails } from "@/lib/notification-email";

const transactionUuidSchema = z.string().uuid();

function dashboardRedirect(request: Request, status: string) {
  let origin = new URL(request.url).origin;
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      origin = new URL(appUrl).origin;
    } catch {
      console.error("APP_URL is invalid while handling the eSewa callback.");
    }
  }
  return NextResponse.redirect(new URL(`/brand/dashboard?payment=${encodeURIComponent(status)}`, origin), 303);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const resultType = url.searchParams.get("result");
  if (resultType !== "success" && resultType !== "failure") {
    return NextResponse.json({ error: "Invalid payment callback." }, { status: 400 });
  }

  const encodedData = url.searchParams.get("data");
  const callback = encodedData ? decodeEsewaCallback(encodedData) ?? {} : undefined;
  const candidateUuid =
    (typeof callback?.transaction_uuid === "string" && callback.transaction_uuid) ||
    url.searchParams.get("transaction_uuid") ||
    "";
  const parsedUuid = transactionUuidSchema.safeParse(candidateUuid);
  if (!parsedUuid.success) return dashboardRedirect(request, "unverified");

  try {
    const processed = await processEsewaPayment(
      parsedUuid.data,
      resultType === "success" && encodedData ? callback : undefined,
    );
    if (
      processed.status === "successful" ||
      processed.status === "failed" ||
      processed.status === "cancelled"
    ) {
      try {
        await sendPendingNotificationEmails();
      } catch (error) {
        console.error("Subscription email delivery will retry during scheduled processing.", error);
      }
    }
    return dashboardRedirect(request, processed.status);
  } catch (error) {
    console.error("Could not verify the eSewa callback.", {
      transactionUuid: parsedUuid.data,
      error: error instanceof Error ? error.message : "Unknown eSewa callback error.",
    });
    return dashboardRedirect(request, "unverified");
  }
}
