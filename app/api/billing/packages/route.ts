import { getConfiguredSubscriptionPackages } from "@/lib/configured-subscription-packages";

export async function GET() {
  const packages = await getConfiguredSubscriptionPackages();
  return Response.json({
    packages,
  }, { headers: { "Cache-Control": "no-store" } });
}
