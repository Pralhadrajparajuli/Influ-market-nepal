import { createHmac, timingSafeEqual } from "node:crypto";

const ESEWA_SANDBOX = {
  formUrl: "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
  statusUrl: "https://rc.esewa.com.np/api/epay/transaction/status/",
};

const ESEWA_PRODUCTION = {
  formUrl: "https://epay.esewa.com.np/api/epay/main/v2/form",
  statusUrl: "https://epay.esewa.com.np/api/epay/transaction/status/",
};

const SIGNED_RESPONSE_FIELDS = new Set([
  "transaction_code",
  "status",
  "total_amount",
  "transaction_uuid",
  "product_code",
  "signed_field_names",
]);

const REQUIRED_RESPONSE_FIELDS = [
  "status",
  "total_amount",
  "transaction_uuid",
  "product_code",
  "signed_field_names",
] as const;

export type EsewaEnvironment = "sandbox" | "production";

export type EsewaConfig = {
  environment: EsewaEnvironment;
  productCode: string;
  secretKey: string;
  formUrl: string;
  statusUrl: string;
  successUrl: string;
  failureUrl: string;
};

export type EsewaPaymentExpectation = {
  transactionUuid: string;
  productCode: string;
  amount: number;
};

export type EsewaTransactionStatus = {
  productCode: string;
  transactionUuid: string;
  totalAmount: string;
  status: "COMPLETE" | "PENDING" | "FULL_REFUND" | "PARTIAL_REFUND" | "AMBIGUOUS" | "NOT_FOUND" | "CANCELED";
  referenceId: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getEsewaConfig(): EsewaConfig {
  const environment = process.env.ESEWA_ENV;
  if (environment !== "sandbox" && environment !== "production") {
    throw new Error("ESEWA_ENV must be set to sandbox or production.");
  }

  const productCode = process.env.ESEWA_PRODUCT_CODE?.trim();
  const secretKey = process.env.ESEWA_SECRET_KEY;
  const appUrl = process.env.APP_URL;
  if (!productCode || !secretKey || !appUrl) {
    throw new Error("ESEWA_PRODUCT_CODE, ESEWA_SECRET_KEY, and APP_URL are required for eSewa checkout.");
  }
  if (environment === "sandbox" && productCode !== "EPAYTEST") {
    throw new Error("The eSewa sandbox must use the official EPAYTEST product code.");
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(appUrl);
  } catch {
    throw new Error("APP_URL must be a valid absolute URL for eSewa callbacks.");
  }
  if (environment === "production" && baseUrl.protocol !== "https:") {
    throw new Error("APP_URL must use HTTPS for production eSewa payments.");
  }

  const endpoints = environment === "sandbox" ? ESEWA_SANDBOX : ESEWA_PRODUCTION;
  return {
    environment,
    productCode,
    secretKey,
    formUrl: endpoints.formUrl,
    statusUrl: endpoints.statusUrl,
    successUrl: new URL("/api/payments/esewa/callback?result=success", baseUrl).toString(),
    failureUrl: new URL("/api/payments/esewa/callback?result=failure", baseUrl).toString(),
  };
}

export function isEsewaConfigured() {
  try {
    getEsewaConfig();
    return true;
  } catch {
    return false;
  }
}

export function amountToPaisa(value: unknown): number | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const raw = String(value).trim();
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(raw)) return undefined;
  const normalized = raw.replaceAll(",", "");
  const [whole, fraction = ""] = normalized.split(".");
  const paisa = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paisa) ? paisa : undefined;
}

function signatureForFields(fields: Record<string, string>, names: readonly string[], secretKey: string) {
  const message = names.map((name) => `${name}=${fields[name]}`).join(",");
  return createHmac("sha256", secretKey).update(message).digest("base64");
}

function signaturesMatch(expected: string, actual: string) {
  const expectedBytes = Buffer.from(expected, "base64");
  const actualBytes = Buffer.from(actual, "base64");
  return expectedBytes.length === actualBytes.length &&
    expectedBytes.length > 0 &&
    timingSafeEqual(expectedBytes, actualBytes);
}

export function createEsewaPaymentFields(
  config: EsewaConfig,
  payment: EsewaPaymentExpectation,
  successUrl = config.successUrl,
  failureUrl = config.failureUrl,
) {
  const fields: Record<string, string> = {
    amount: String(payment.amount),
    tax_amount: "0",
    total_amount: String(payment.amount),
    transaction_uuid: payment.transactionUuid,
    product_code: payment.productCode,
    product_service_charge: "0",
    product_delivery_charge: "0",
    success_url: successUrl,
    failure_url: failureUrl,
    signed_field_names: "total_amount,transaction_uuid,product_code",
  };
  fields.signature = signatureForFields(
    fields,
    ["total_amount", "transaction_uuid", "product_code"],
    config.secretKey,
  );
  return fields;
}

export function decodeEsewaCallback(encodedData: string): Record<string, unknown> | undefined {
  if (encodedData.length > 12_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encodedData)) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encodedData, "base64").toString("utf8"));
  } catch {
    return undefined;
  }
  return isRecord(parsed) ? parsed : undefined;
}

export function verifyEsewaCallback(
  callback: Record<string, unknown>,
  config: Pick<EsewaConfig, "secretKey">,
  expected: EsewaPaymentExpectation,
) {
  const parsed = callback;

  const namesValue = parsed.signed_field_names;
  const providedSignature = parsed.signature;
  if (typeof namesValue !== "string" || typeof providedSignature !== "string") return false;

  const names = namesValue.split(",");
  if (
    names.some((name) => !SIGNED_RESPONSE_FIELDS.has(name)) ||
    new Set(names).size !== names.length ||
    REQUIRED_RESPONSE_FIELDS.some((name) => !names.includes(name))
  ) {
    return false;
  }

  const fields: Record<string, string> = {};
  for (const name of names) {
    const value = parsed[name];
    if (typeof value !== "string" || value.length === 0) return false;
    fields[name] = value;
  }

  const expectedSignature = signatureForFields(fields, names, config.secretKey);
  if (!signaturesMatch(expectedSignature, providedSignature)) return false;

  return parsed.status === "COMPLETE" &&
    parsed.transaction_uuid === expected.transactionUuid &&
    parsed.product_code === expected.productCode &&
    amountToPaisa(parsed.total_amount) === expected.amount * 100;
}

export async function fetchEsewaTransactionStatus(
  config: Pick<EsewaConfig, "statusUrl">,
  payment: EsewaPaymentExpectation,
): Promise<EsewaTransactionStatus> {
  const url = new URL(config.statusUrl);
  url.searchParams.set("product_code", payment.productCode);
  url.searchParams.set("total_amount", String(payment.amount));
  url.searchParams.set("transaction_uuid", payment.transactionUuid);

  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`eSewa transaction status request failed with HTTP ${response.status}.`);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("eSewa returned an invalid transaction status response.");
  }
  if (!isRecord(body)) throw new Error("eSewa returned an invalid transaction status response.");

  const status = body.status;
  const validStatuses = new Set([
    "COMPLETE",
    "PENDING",
    "FULL_REFUND",
    "PARTIAL_REFUND",
    "AMBIGUOUS",
    "NOT_FOUND",
    "CANCELED",
  ]);
  if (
    typeof body.product_code !== "string" ||
    typeof body.transaction_uuid !== "string" ||
    (typeof body.total_amount !== "string" && typeof body.total_amount !== "number") ||
    typeof status !== "string" ||
    !validStatuses.has(status)
  ) {
    throw new Error("eSewa returned an incomplete transaction status response.");
  }

  return {
    productCode: body.product_code,
    transactionUuid: body.transaction_uuid,
    totalAmount: String(body.total_amount),
    status: status as EsewaTransactionStatus["status"],
    referenceId: typeof body.ref_id === "string" ? body.ref_id : null,
  };
}

export function statusMatchesPayment(
  status: EsewaTransactionStatus,
  payment: EsewaPaymentExpectation,
) {
  return status.productCode === payment.productCode &&
    status.transactionUuid === payment.transactionUuid &&
    amountToPaisa(status.totalAmount) === payment.amount * 100;
}
