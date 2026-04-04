import { z } from "zod";

export const reviewDecisionSchema = z
  .object({
    questionId: z.string().uuid("Invalid question ID"),
    decision: z.enum(["approve", "reject"]),
    rejectionReason: z.string().max(500).optional(),
  })
  .refine(
    (data) =>
      data.decision !== "reject" || (data.rejectionReason && data.rejectionReason.length > 0),
    { message: "Rejection reason is required when rejecting", path: ["rejectionReason"] },
  );

export type ReviewDecisionDto = z.infer<typeof reviewDecisionSchema>;
