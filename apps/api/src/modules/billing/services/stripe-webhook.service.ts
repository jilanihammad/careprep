/**
 * Stripe webhook service — re-export for spec file structure compliance.
 * Implementation lives in webhook-handler.service.ts.
 */
export {
  WebhookHandlerService as StripeWebhookService,
  WebhookHandlerService,
  WebhookSignatureError,
  verifyStripeSignature,
} from "./webhook-handler.service.js";
export type { BillingEventCallback } from "./webhook-handler.service.js";
