import assert from "node:assert/strict";
import test from "node:test";
import {
  initiateKhaltiPayment,
  khaltiStatusMatchesPayment,
  lookupKhaltiPayment,
  mapKhaltiStatusToLocal,
  nprToPaisa,
} from "../lib/khalti.ts";

test("Khalti converts NPR amounts to whole paisa", () => {
  assert.equal(nprToPaisa(10), 1000);
  assert.equal(nprToPaisa(30), 3000);
  assert.throws(() => nprToPaisa(0));
  assert.throws(() => nprToPaisa(10.5));
});

test("Khalti lookup verification requires matching pidx and exact paisa amount", () => {
  assert.equal(
    khaltiStatusMatchesPayment(
      { pidx: "pidx-123", totalAmountPaisa: 1000 },
      { pidx: "pidx-123", amountNpr: 10 },
    ),
    true,
  );
  assert.equal(
    khaltiStatusMatchesPayment(
      { pidx: "pidx-123", totalAmountPaisa: 2000 },
      { pidx: "pidx-123", amountNpr: 10 },
    ),
    false,
  );
  assert.equal(
    khaltiStatusMatchesPayment(
      { pidx: "other-pidx", totalAmountPaisa: 1000 },
      { pidx: "pidx-123", amountNpr: 10 },
    ),
    false,
  );
});

test("Khalti statuses map cleanly to local payment outcomes", () => {
  assert.equal(mapKhaltiStatusToLocal({ status: "Completed", refunded: false }), "successful");
  assert.equal(mapKhaltiStatusToLocal({ status: "Completed", refunded: true }), "failed");
  assert.equal(mapKhaltiStatusToLocal({ status: "Pending", refunded: false }), "pending");
  assert.equal(mapKhaltiStatusToLocal({ status: "Initiated", refunded: false }), "pending");
  assert.equal(mapKhaltiStatusToLocal({ status: "User canceled", refunded: false }), "cancelled");
  assert.equal(mapKhaltiStatusToLocal({ status: "Expired", refunded: false }), "failed");
  assert.equal(mapKhaltiStatusToLocal({ status: "Partially refunded", refunded: true }), "failed");
});

test("Khalti lookup reads HTTP 400 User canceled responses and initiate checks trusted hosts", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          pidx: "pidx-cancel",
          total_amount: 1000,
          status: "User canceled",
          transaction_id: null,
          fee: 0,
          refunded: false,
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    const lookup = await lookupKhaltiPayment(
      { lookupUrl: "https://dev.khalti.com/api/v2/epayment/lookup/", secretKey: "test-key" },
      "pidx-cancel",
    );
    assert.equal(lookup.status, "User canceled");
    assert.equal(mapKhaltiStatusToLocal(lookup), "cancelled");

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          pidx: "pidx-ok",
          payment_url: "https://evil.example.test/?pidx=pidx-ok",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    await assert.rejects(
      () =>
        initiateKhaltiPayment(
          {
            initiateUrl: "https://dev.khalti.com/api/v2/epayment/initiate/",
            secretKey: "test-key",
            returnUrl: "http://localhost:3000/api/payments/khalti/callback",
            websiteUrl: "http://localhost:3000",
            allowedPayHost: "test-pay.khalti.com",
          },
          { transactionUuid: "tx-1", packageName: "Basic", amountNpr: 10 },
        ),
      /untrusted payment checkout URL/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
