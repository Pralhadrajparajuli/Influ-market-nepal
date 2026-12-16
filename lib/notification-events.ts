export function createPaymentFailureNotification(input: {
  paymentId: string;
  packageName: string;
  amount: number;
  cancelled: boolean;
}) {
  return {
    eventKey: `payment-failed:${input.paymentId}`,
    type: "payment_failed",
    title: input.cancelled ? "Payment cancelled" : "Payment failed",
    message: `${input.packageName} payment for NPR ${input.amount} was not completed. You can try purchasing the package again.`,
  };
}

export function createNewMessageNotification(input: {
  messageId: string;
  senderName: string;
  body: string;
}) {
  return {
    eventKey: `message:${input.messageId}`,
    type: "new_message",
    title: `New message from ${input.senderName}`,
    message: `${input.senderName}: ${input.body.slice(0, 160)}`,
  };
}
