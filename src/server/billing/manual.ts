import type { PaymentProvider } from "./types";

/** Bank deposit, cash or a wallet with no API. An administrator confirms the money arrived. */
export const manual: PaymentProvider = {
  id: "manual",
  label: "Transfer and confirm",
  hint: "Pay by transfer, then send us the transaction number",
  configured: () => Boolean(process.env.MANUAL_PAYMENT_INSTRUCTIONS),
  supports: () => true,
  checkout: async ({ returnUrl }) => ({ redirectUrl: returnUrl }),
  verify: async () => ({ status: "pending" }),
};
