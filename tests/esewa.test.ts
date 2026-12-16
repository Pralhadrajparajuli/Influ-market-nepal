import assert from "node:assert/strict";
import test from "node:test";
import {
  amountToPaisa,
  createEsewaPaymentFields,
  decodeEsewaCallback,
  statusMatchesPayment,
  verifyEsewaCallback,
} from "../lib/esewa.ts";
import { matchesSubscriptionPackageName } from "../lib/subscription-packages.ts";

const config = {
  environment: "sandbox" as const,
  productCode: "EPAYTEST",
  secretKey: "unit-test-key",
  formUrl: "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
  statusUrl: "https://rc.esewa.com.np/api/epay/transaction/status/",
  successUrl: "https://example.test/api/payments/esewa/callback?result=success",
  failureUrl: "https://example.test/api/payments/esewa/callback?result=failure",
};

test("eSewa checkout fields use the documented signature order and fixed server amount", () => {
  const fields = createEsewaPaymentFields(config, {
    transactionUuid: "checkout-123",
    productCode: "EPAYTEST",
    amount: 10,
  });

  assert.equal(fields.total_amount, "10");
  assert.equal(fields.tax_amount, "0");
  assert.equal(fields.product_service_charge, "0");
  assert.equal(fields.product_delivery_charge, "0");
  assert.equal(fields.signed_field_names, "total_amount,transaction_uuid,product_code");
  assert.equal(fields.signature, "hvaY1ZfA4wxpIS3/BwdwDLHDTqOjPhSC22EpK12pJ7I=");
});

test("signed eSewa callback is accepted only for the expected amount and transaction", () => {
  const callbackData = {
    transaction_code: "TRANS-1",
    status: "COMPLETE",
    total_amount: "10.0",
    transaction_uuid: "checkout-123",
    product_code: "EPAYTEST",
    signed_field_names: "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names",
    signature: "Ub7ePO/Sxjfi9IDRgaxpSGgPGgR4J5s3k3KfIJTTnJ8=",
  };
  const encoded = Buffer.from(JSON.stringify(callbackData)).toString("base64");
  const decoded = decodeEsewaCallback(encoded);
  assert.ok(decoded);
  assert.equal(verifyEsewaCallback(decoded, config, {
    transactionUuid: "checkout-123",
    productCode: "EPAYTEST",
    amount: 10,
  }), true);
  assert.equal(verifyEsewaCallback(decoded, config, {
    transactionUuid: "checkout-123",
    productCode: "EPAYTEST",
    amount: 20,
  }), false);

  const tampered = { ...decoded, transaction_uuid: "other-transaction" };
  assert.equal(verifyEsewaCallback(tampered, config, {
    transactionUuid: "other-transaction",
    productCode: "EPAYTEST",
    amount: 10,
  }), false);
});

test("eSewa amounts are parsed exactly and transaction status must match the order", () => {
  assert.equal(amountToPaisa("10"), 1000);
  assert.equal(amountToPaisa("10.0"), 1000);
  assert.equal(amountToPaisa("1,000.25"), 100025);
  assert.equal(amountToPaisa("1,00.25"), undefined);
  assert.equal(amountToPaisa("-10"), undefined);

  assert.equal(statusMatchesPayment({
    productCode: "EPAYTEST",
    transactionUuid: "checkout-123",
    totalAmount: "10.0",
    status: "COMPLETE",
    referenceId: "REF-1",
  }, {
    productCode: "EPAYTEST",
    transactionUuid: "checkout-123",
    amount: 10,
  }), true);
});

test("renamed packages continue accepting already-created eSewa payments", () => {
  assert.equal(matchesSubscriptionPackageName("starter", "Basic"), true);
  assert.equal(matchesSubscriptionPackageName("starter", "Starter"), true);
  assert.equal(matchesSubscriptionPackageName("growth", "Premium"), true);
  assert.equal(matchesSubscriptionPackageName("agency", "Agency"), true);
  assert.equal(matchesSubscriptionPackageName("starter", "Premium"), false);
});
