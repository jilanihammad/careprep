import type { FastifyPluginAsync } from "fastify";
import type { QuestionBankController } from "./question-bank.controller.js";
import { authorize } from "../../middleware/rbac.js";
import { UserRole } from "@careprep/db";

export function buildQuestionBankRoutes(
  controller: QuestionBankController,
  authenticate: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    // All question bank routes require authentication
    app.register(async (protectedScope) => {
      await protectedScope.register(authenticate);

      // Complaint categories for session creation
      protectedScope.get("/question-bank/categories", (req, reply) =>
        controller.listCategories(req, reply),
      );

      // Question selection (any authenticated user)
      protectedScope.get("/select", (req, reply) => controller.selectQuestions(req, reply));

      // Get questions for a facility
      protectedScope.get("/facilities/:fid/question-bank", (req, reply) =>
        controller.getByFacility(req, reply),
      );

      // Get single question
      protectedScope.get("/question-bank/:id", (req, reply) => controller.getById(req, reply));

      // Create question (FACILITY_ADMIN+)
      protectedScope.post(
        "/question-bank",
        {
          preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
        },
        (req, reply) => controller.create(req, reply),
      );

      // Update question (FACILITY_ADMIN+)
      protectedScope.put(
        "/question-bank/:id",
        {
          preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
        },
        (req, reply) => controller.update(req, reply),
      );

      // Fork global question to facility (FACILITY_ADMIN+)
      protectedScope.post(
        "/question-bank/:id/fork",
        {
          preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
        },
        (req, reply) => controller.forkToFacility(req, reply),
      );

      // Governance: admin review of LLM suggestions (SUPER_ADMIN only)
      protectedScope.get(
        "/admin/review/llm-suggestions",
        {
          preHandler: authorize([UserRole.SUPER_ADMIN]),
        },
        (req, reply) => controller.getPendingReview(req, reply),
      );

      protectedScope.put(
        "/admin/review/llm-suggestions",
        {
          preHandler: authorize([UserRole.SUPER_ADMIN]),
        },
        (req, reply) => controller.reviewQuestion(req, reply),
      );
    });
  };
}
