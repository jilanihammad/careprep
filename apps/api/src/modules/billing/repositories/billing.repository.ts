import type { PrismaClient, SubscriptionTier } from "@careprep/db";
import type { IBillingRepository } from "../interfaces/billing-repository.interface.js";
import type { BillingEvent, SubscriptionRecord } from "../types/billing.types.js";

/**
 * Billing repository backed by Prisma.
 * Handles subscription CRUD and billing event idempotency tracking.
 *
 * NOTE: The billing_events table does not yet exist in the Prisma schema.
 * We use an in-memory Map as a stand-in until the migration is created.
 * The Subscription model already exists in the schema.
 */
export class BillingRepository implements IBillingRepository {
  /**
   * In-memory billing events store.
   * Replace with Prisma table once migration adds `BillingEvent` model.
   */
  private readonly eventStore = new Map<string, BillingEvent>();

  constructor(private readonly db: PrismaClient) {}

  async findSubscriptionByFacilityId(facilityId: string): Promise<SubscriptionRecord | null> {
    const row = await this.db.subscription.findUnique({
      where: { facilityId },
    });
    return row ? this.toRecord(row) : null;
  }

  async findSubscriptionByStripeId(stripeSubId: string): Promise<SubscriptionRecord | null> {
    const row = await this.db.subscription.findFirst({
      where: { stripeSubscriptionId: stripeSubId },
    });
    return row ? this.toRecord(row) : null;
  }

  async upsertSubscription(data: {
    facilityId: string;
    stripeSubscriptionId: string;
    tier: SubscriptionTier;
    status: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
  }): Promise<SubscriptionRecord> {
    const row = await this.db.subscription.upsert({
      where: { facilityId: data.facilityId },
      create: data,
      update: {
        stripeSubscriptionId: data.stripeSubscriptionId,
        tier: data.tier,
        status: data.status,
        currentPeriodStart: data.currentPeriodStart,
        currentPeriodEnd: data.currentPeriodEnd,
      },
    });
    return this.toRecord(row);
  }

  async deleteSubscription(facilityId: string): Promise<void> {
    await this.db.subscription.deleteMany({
      where: { facilityId },
    });
  }

  async updateStripeCustomerId(facilityId: string, stripeCustomerId: string): Promise<void> {
    await this.db.organization.update({
      where: { id: facilityId },
      data: { stripeCustomerId },
    });
  }

  async hasProcessedEvent(stripeEventId: string): Promise<boolean> {
    return this.eventStore.has(stripeEventId);
  }

  async recordEvent(event: Omit<BillingEvent, "id" | "processedAt">): Promise<BillingEvent> {
    const record: BillingEvent = {
      id: crypto.randomUUID(),
      stripeEventId: event.stripeEventId,
      eventType: event.eventType,
      facilityId: event.facilityId,
      processedAt: new Date(),
      payload: event.payload,
    };
    this.eventStore.set(event.stripeEventId, record);
    return record;
  }

  async getStripeCustomerId(facilityId: string): Promise<string | null> {
    const org = await this.db.organization.findUnique({
      where: { id: facilityId },
      select: { stripeCustomerId: true },
    });
    return org?.stripeCustomerId ?? null;
  }

  private toRecord(row: {
    id: string;
    facilityId: string;
    stripeSubscriptionId: string;
    tier: SubscriptionTier;
    status: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
  }): SubscriptionRecord {
    return {
      id: row.id,
      facilityId: row.facilityId,
      stripeSubscriptionId: row.stripeSubscriptionId,
      tier: row.tier,
      status: row.status,
      currentPeriodStart: row.currentPeriodStart,
      currentPeriodEnd: row.currentPeriodEnd,
    };
  }
}
