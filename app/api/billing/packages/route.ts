import { getConfiguredSubscriptionPackages } from "@/lib/configured-subscription-packages";
import { isEsewaConfigured } from "@/lib/esewa";
import { isKhaltiConfigured } from "@/lib/khalti";

export async function GET() {
  const packages = await getConfiguredSubscriptionPackages();
  return Response.json({
    packages,
    paymentMethods: {
      esewa: isEsewaConfigured(),
      khalti: isKhaltiConfigured(),
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
