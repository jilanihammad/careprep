import { z } from "zod";

export const checkoutSchema = z.object({
  facilityId: z.string().uuid("Invalid facility ID"),
  tier: z.enum(["STARTER", "PROFESSIONAL", "ENTERPRISE"]),
  successUrl: z.string().url("Invalid success URL"),
  cancelUrl: z.string().url("Invalid cancel URL"),
});

export type CheckoutDto = z.infer<typeof checkoutSchema>;

export const portalSchema = z.object({
  facilityId: z.string().uuid("Invalid facility ID"),
  returnUrl: z.string().url("Invalid return URL"),
});

export type PortalDto = z.infer<typeof portalSchema>;
