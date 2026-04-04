/**
 * Stripe webhook event shape (simplified).
 * We don't install the Stripe SDK — just define the subset we need.
 */
export interface StripeWebhookEvent {
  id: string;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
  created: number;
}

/**
 * Stripe subscription object subset — only the fields we read.
 */
export interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  items: {
    data: Array<{
      price: {
        lookup_key?: string;
        metadata?: Record<string, string>;
      };
    }>;
  };
  current_period_start: number;
  current_period_end: number;
  metadata?: Record<string, string>;
}

/**
 * Stripe checkout session object subset.
 */
export interface StripeCheckoutSession {
  id: string;
  customer: string;
  subscription: string;
  metadata?: Record<string, string>;
}

/**
 * Stripe invoice object subset.
 */
export interface StripeInvoice {
  id: string;
  customer: string;
  subscription: string;
  status: string;
}
