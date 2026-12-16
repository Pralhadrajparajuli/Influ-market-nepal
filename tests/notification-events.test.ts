import assert from "node:assert/strict";
import test from "node:test";
import {
  createNewMessageNotification,
  createPaymentFailureNotification,
} from "../lib/notification-events.ts";

test("payment failure notifications carry a stable event key and the package outcome", () => {
  assert.deepEqual(createPaymentFailureNotification({
    paymentId: "payment-1",
    packageName: "Basic",
    amount: 10,
    cancelled: false,
  }), {
    eventKey: "payment-failed:payment-1",
    type: "payment_failed",
    title: "Payment failed",
    message: "Basic payment for NPR 10 was not completed. You can try purchasing the package again.",
  });

  assert.equal(createPaymentFailureNotification({
    paymentId: "payment-2",
    packageName: "Premium",
    amount: 20,
    cancelled: true,
  }).title, "Payment cancelled");
});

test("new message notifications identify the sender and keep the preview short", () => {
  const notification = createNewMessageNotification({
    messageId: "message-1",
    senderName: "Influencer",
    body: "x".repeat(200),
  });

  assert.equal(notification.eventKey, "message:message-1");
  assert.equal(notification.type, "new_message");
  assert.equal(notification.title, "New message from Influencer");
  assert.equal(notification.message.length, "Influencer: ".length + 160);
});
