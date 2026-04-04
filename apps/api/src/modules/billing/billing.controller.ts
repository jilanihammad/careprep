import type { FastifyRequest, FastifyReply } from "fastify";
import type { IBillingService } from "./interfaces/billing-service.interface.js";
import { checkoutSchema, portalSchema } from "./dtos/checkout.dto.js";
import { WebhookSignatureError } from "./services/webhook-handler.service.js";

/**
 * Billing controller — thin layer mapping HTTP to service calls.
 * No business logic here — that lives in the service layer.
 * Structured logging: checkout.initiated, webhook.received/processed/failed, subscription.queried.
 */
export class BillingController {
  constructor(private readonly billingService: IBillingService) {}

  async checkout(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const parsed = checkoutSchema.safeParse(request.body);
    if (!parsed.success) {
      await reply.status(400).send({
        statusCode: 400,
        error: "Validation Error",
        message: parsed.error.issues.map((i) => i.message).join(", "),
      });
      return;
    }

    const { facilityId, tier, successUrl, cancelUrl } = parsed.data;

    request.log.info(
      { event: "checkout.initiated", facilityId, tier },
      "Checkout session initiated",
    );

    const result = await this.billingService.createCheckoutSession(
      facilityId,
      tier,
      successUrl,
      cancelUrl,
    );

    await reply.send({ data: result });
  }

  async portal(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const parsed = portalSchema.safeParse(request.body);
    if (!parsed.success) {
      await reply.status(400).send({
        statusCode: 400,
        error: "Validation Error",
        message: parsed.error.issues.map((i) => i.message).join(", "),
      });
      return;
    }

    const { facilityId, returnUrl } = parsed.data;
    const result = await this.billingService.createPortalSession(facilityId, returnUrl);

    await reply.send({ data: result });
  }

  async webhook(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const signature = request.headers["stripe-signature"] as string | undefined;
    if (!signature) {
      request.log.warn({ event: "webhook.received" }, "Webhook missing stripe-signature header");
      await reply.status(400).send({
        statusCode: 400,
        error: "Bad Request",
        message: "Missing stripe-signature header",
      });
      return;
    }

    // Webhook needs the raw body for signature verification
    const rawBody = (request as RawBodyRequest).rawBody ?? JSON.stringify(request.body);

    request.log.info({ event: "webhook.received" }, "Stripe webhook received");

    try {
      const processed = await this.billingService.handleWebhook(rawBody, signature);
      request.log.info(
        { event: processed ? "webhook.processed" : "webhook.duplicate" },
        "Stripe webhook handled",
      );
      await reply.send({ received: true, processed });
    } catch (err) {
      if (err instanceof WebhookSignatureError) {
        request.log.warn(
          { event: "webhook.failed", reason: (err as Error).message },
          "Webhook signature verification failed",
        );
        await reply.status(400).send({
          statusCode: 400,
          error: "Bad Request",
          message: "Webhook signature verification failed",
        });
        return;
      }
      throw err;
    }
  }

  async getSubscription(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const parsed = request.query as Record<string, unknown>;
    const facilityId = parsed["facilityId"] as string | undefined;

    if (!facilityId) {
      await reply.status(400).send({
        statusCode: 400,
        error: "Bad Request",
        message: "facilityId query parameter required",
      });
      return;
    }

    request.log.info({ event: "subscription.queried", facilityId }, "Subscription status queried");

    const sub = await this.billingService.getSubscription(facilityId);
    await reply.send({ data: sub });
  }
}

interface RawBodyRequest extends FastifyRequest {
  rawBody?: string;
}
