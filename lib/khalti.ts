const KHALTI_SANDBOX = {
  initiateUrl: "https://dev.khalti.com/api/v2/epayment/initiate/",
  lookupUrl: "https://dev.khalti.com/api/v2/epayment/lookup/",
  productCode: "KHALTI_SANDBOX",
  allowedPayHost: "test-pay.khalti.com",
};

const KHALTI_PRODUCTION = {
  initiateUrl: "https://khalti.com/api/v2/epayment/initiate/",
  lookupUrl: "https://khalti.com/api/v2/epayment/lookup/",
  productCode: "KHALTI_LIVE",
  allowedPayHost: "pay.khalti.com",
};

const VALID_KHALTI_STATUSES = new Set([
  "Completed",
  "Pending",
  "Initiated",
  "Refunded",
  "Partially refunded",
  "Partially Refunded",
  "Expired",
  "User canceled",
  "User Canceled",
  "Canceled",
]);

export type KhaltiEnvironment = "sandbox" | "production";

export type KhaltiConfig = {
  environment: KhaltiEnvironment;
  secretKey: string;
  productCode: string;
  initiateUrl: string;
  lookupUrl: string;
  returnUrl: string;
  websiteUrl: string;
  allowedPayHost: string;
};

export type KhaltiInitiateInput = {
  transactionUuid: string;
  packageName: string;
  amountNpr: number;
  customerInfo?: {
    name?: string;
    email?: string;
  };
};

export type KhaltiInitiateResult = {
  pidx: string;
  paymentUrl: string;
  expiresAt: string | null;
  expiresIn: number | null;
};

export type KhaltiLookupResult = {
  pidx: string;
  totalAmountPaisa: number;
  status: string;
  transactionId: string | null;
  feePaisa: number;
  refunded: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getKhaltiConfig(): KhaltiConfig {
  const environment = process.env.KHALTI_ENV;
  if (environment !== "sandbox" && environment !== "production") {
    throw new Error("KHALTI_ENV must be set to sandbox or production.");
  }

  const secretKey = process.env.KHALTI_SECRET_KEY?.trim();
  const appUrl = process.env.APP_URL;
  if (!secretKey || !appUrl) {
    throw new Error("KHALTI_SECRET_KEY and APP_URL are required for Khalti checkout.");
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(appUrl);
  } catch {
    throw new Error("APP_URL must be a valid absolute URL for Khalti callbacks.");
  }
  if (environment === "production" && baseUrl.protocol !== "https:") {
    throw new Error("APP_URL must use HTTPS for production Khalti payments.");
  }

  const endpoints = environment === "sandbox" ? KHALTI_SANDBOX : KHALTI_PRODUCTION;
  return {
    environment,
    secretKey,
    productCode: endpoints.productCode,
    initiateUrl: endpoints.initiateUrl,
    lookupUrl: endpoints.lookupUrl,
    returnUrl: new URL("/api/payments/khalti/callback", baseUrl).toString(),
    websiteUrl: baseUrl.origin,
    allowedPayHost: endpoints.allowedPayHost,
  };
}

export function isKhaltiConfigured() {
  try {
    getKhaltiConfig();
    return true;
  } catch {
    return false;
  }
}

export function nprToPaisa(amountNpr: number): number {
  if (!Number.isSafeInteger(amountNpr) || amountNpr < 1) {
    throw new Error("Khalti payment amount must be a positive whole NPR value.");
  }
  const paisa = amountNpr * 100;
  if (!Number.isSafeInteger(paisa)) {
    throw new Error("Khalti payment amount exceeds the maximum safe integer.");
  }
  return paisa;
}

export async function initiateKhaltiPayment(
  config: Pick<KhaltiConfig, "initiateUrl" | "secretKey" | "returnUrl" | "websiteUrl" | "allowedPayHost">,
  input: KhaltiInitiateInput,
): Promise<KhaltiInitiateResult> {
  const payload: Record<string, unknown> = {
    return_url: config.returnUrl,
    website_url: config.websiteUrl,
    amount: nprToPaisa(input.amountNpr),
    purchase_order_id: input.transactionUuid,
    purchase_order_name: `${input.packageName} Subscription`,
  };
  if (input.customerInfo?.name || input.customerInfo?.email) {
    payload.customer_info = {
      ...(input.customerInfo.name ? { name: input.customerInfo.name } : {}),
      ...(input.customerInfo.email ? { email: input.customerInfo.email } : {}),
    };
  }

  const response = await fetch(config.initiateUrl, {
    method: "POST",
    headers: {
      Authorization: `Key ${config.secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error(`Khalti payment initiation failed with HTTP ${response.status}.`);
  }

  if (!response.ok || !isRecord(body)) {
    const detail = isRecord(body) && typeof body.detail === "string" ? ` (${body.detail})` : "";
    throw new Error(`Khalti payment initiation failed with HTTP ${response.status}${detail}.`);
  }

  if (typeof body.pidx !== "string" || !body.pidx || typeof body.payment_url !== "string") {
    throw new Error("Khalti returned an incomplete payment initiation response.");
  }

  let parsedPaymentUrl: URL;
  try {
    parsedPaymentUrl = new URL(body.payment_url);
  } catch {
    throw new Error("Khalti returned an invalid payment checkout URL.");
  }
  if (
    parsedPaymentUrl.protocol !== "https:" ||
    (parsedPaymentUrl.hostname !== config.allowedPayHost && !parsedPaymentUrl.hostname.endsWith(".khalti.com"))
  ) {
    throw new Error("Khalti returned an untrusted payment checkout URL.");
  }

  return {
    pidx: body.pidx,
    paymentUrl: parsedPaymentUrl.toString(),
    expiresAt: typeof body.expires_at === "string" ? body.expires_at : null,
    expiresIn: typeof body.expires_in === "number" ? body.expires_in : null,
  };
}

export async function lookupKhaltiPayment(
  config: Pick<KhaltiConfig, "lookupUrl" | "secretKey">,
  pidx: string,
): Promise<KhaltiLookupResult> {
  const response = await fetch(config.lookupUrl, {
    method: "POST",
    headers: {
      Authorization: `Key ${config.secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ pidx }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error(`Khalti lookup failed with HTTP ${response.status}.`);
  }

  // Khalti returns HTTP 400 with valid JSON body for statuses such as "User canceled".
  if ((!response.ok && response.status !== 400) || !isRecord(body)) {
    throw new Error(`Khalti transaction lookup failed with HTTP ${response.status}.`);
  }

  if (
    typeof body.pidx !== "string" ||
    typeof body.total_amount !== "number" ||
    !Number.isSafeInteger(body.total_amount) ||
    typeof body.status !== "string" ||
    !VALID_KHALTI_STATUSES.has(body.status)
  ) {
    throw new Error("Khalti returned an incomplete transaction lookup response.");
  }

  return {
    pidx: body.pidx,
    totalAmountPaisa: body.total_amount,
    status: body.status,
    transactionId: typeof body.transaction_id === "string" ? body.transaction_id : null,
    feePaisa: typeof body.fee === "number" && Number.isSafeInteger(body.fee) ? body.fee : 0,
    refunded: body.refunded === true,
  };
}

export function khaltiStatusMatchesPayment(
  lookup: Pick<KhaltiLookupResult, "pidx" | "totalAmountPaisa">,
  expected: { pidx: string; amountNpr: number },
) {
  return lookup.pidx === expected.pidx && lookup.totalAmountPaisa === nprToPaisa(expected.amountNpr);
}

export function mapKhaltiStatusToLocal(
  lookup: Pick<KhaltiLookupResult, "status" | "refunded">,
): "successful" | "pending" | "failed" | "cancelled" | "unverified" {
  if (lookup.status === "Completed" && !lookup.refunded) {
    return "successful";
  }
  if (lookup.status === "Pending" || lookup.status === "Initiated") {
    return "pending";
  }
  const normalized = lookup.status.toLowerCase();
  if (normalized === "user canceled" || normalized === "canceled") {
    return "cancelled";
  }
  if (
    normalized === "expired" ||
    normalized === "refunded" ||
    normalized === "partially refunded" ||
    lookup.refunded
  ) {
    return "failed";
  }
  return "unverified";
}
