import { NextResponse } from "next/server";
import { z } from "zod";
import { getBrandPaymentRedirectUrl, processEsewaPayment } from "@/lib/billing";
import { decodeEsewaCallback } from "@/lib/esewa";
import { sendPendingNotificationEmails } from "@/lib/notification-email";

const transactionUuidSchema = z.string().uuid();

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
  if (!parsedUuid.success) {
    return NextResponse.redirect(getBrandPaymentRedirectUrl(request.url, "unverified"), 303);
  }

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
    return NextResponse.redirect(getBrandPaymentRedirectUrl(request.url, processed.status), 303);
  } catch (error) {
    console.error("Could not verify the eSewa callback.", {
      transactionUuid: parsedUuid.data,
      error: error instanceof Error ? error.message : "Unknown eSewa callback error.",
    });
    return NextResponse.redirect(getBrandPaymentRedirectUrl(request.url, "unverified"), 303);
  }
}
