import { NextResponse } from "next/server";
import { z } from "zod";
import { getBrandPaymentRedirectUrl, processKhaltiPayment } from "@/lib/billing";
import { sendPendingNotificationEmails } from "@/lib/notification-email";

const pidxSchema = z.string().trim().min(4).max(128);
const transactionUuidSchema = z.string().uuid();

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawPidx = url.searchParams.get("pidx") ?? "";
  const rawPurchaseOrderId = url.searchParams.get("purchase_order_id") ?? "";

  const parsedPidx = pidxSchema.safeParse(rawPidx);
  const parsedPurchaseOrderId = rawPurchaseOrderId
    ? transactionUuidSchema.safeParse(rawPurchaseOrderId)
    : null;

  if (!parsedPidx.success && !parsedPurchaseOrderId?.success) {
    return NextResponse.redirect(getBrandPaymentRedirectUrl(request.url, "unverified"), 303);
  }

  try {
    const processed = await processKhaltiPayment({
      pidx: parsedPidx.success ? parsedPidx.data : undefined,
      transactionUuid: parsedPurchaseOrderId?.success ? parsedPurchaseOrderId.data : undefined,
    });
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
    console.error("Could not verify the Khalti callback.", {
      pidx: parsedPidx.success ? parsedPidx.data : undefined,
      error: error instanceof Error ? error.message : "Unknown Khalti callback error.",
    });
    return NextResponse.redirect(getBrandPaymentRedirectUrl(request.url, "unverified"), 303);
  }
}
