import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { SessionRepository } from "./repositories/session.repository.js";
import { SessionService } from "./services/session.service.js";
import { ChecklistEngineService } from "./services/checklist-engine.service.js";
import { EmergencyCheckService } from "./services/emergency-check.service.js";
import { StateMachineService } from "./services/state-machine.service.js";
import { AutoPopulateService } from "./services/auto-populate.service.js";
import { ChecklistMergerService } from "./services/checklist-merger.service.js";
import { ChecklistAugmentationContextService } from "./services/checklist-augmentation-context.service.js";
import { ChecklistExtractionService } from "./services/checklist-extraction.service.js";
import { SessionController } from "./session.controller.js";
import { buildSessionRoutes } from "./session.routes.js";
import { globalEventBus } from "../../events/event-bus.js";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";
import { ReadinessService } from "../readiness/services/readiness.service.js";

/**
 * Session module Fastify plugin.
 * Wires DI (repository -> services -> controller) and registers routes.
 *
 * Injects llmService and questionBank decorations from the Fastify instance
 * when available, enabling LLM-powered checklist generation.
 */
export function buildSessionModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    // --- DI Wiring (ONLY place services are instantiated) ---

    // Repository
    const sessionRepo = new SessionRepository(prisma);

    // Look up default complaint category ("OTHER") for session creation.
    // Wrapped in try/catch so the module boots even if the DB isn't seeded yet.
    let defaultComplaintCategoryId: string | undefined;
    try {
      const otherCategory = await prisma.complaintCategory.findFirst({
        where: { code: "OTHER" },
      });
      defaultComplaintCategoryId = otherCategory?.id;
    } catch {
      app.log.warn("Could not look up default complaint category — DB may not be seeded");
    }

    // Sub-services for checklist pipeline
    const emergencyCheck = new EmergencyCheckService();
    const merger = new ChecklistMergerService();
    const autoPopulate = new AutoPopulateService();
    const augmentationContext = new ChecklistAugmentationContextService(prisma);
    const stateMachine = new StateMachineService();
    const readinessService = new ReadinessService(prisma, globalEventBus);

    // Inject llmService from app decorations if available (decorated by llmModule)
    const llmService = "llmService" in app ? app.llmService : undefined;

    // Inject questionSelectionService from app decorations (decorated by questionBankModule)
    const questionBank =
      "questionSelectionService" in app ? app.questionSelectionService : undefined;

    const checklistEngine = new ChecklistEngineService(
      emergencyCheck,
      merger,
      autoPopulate,
      questionBank ?? null,
      llmService ?? null,
      augmentationContext,
    );

    // Session service (depends on interfaces)
    const sessionService = new SessionService(
      sessionRepo,
      stateMachine,
      checklistEngine,
      readinessService,
      globalEventBus,
      defaultComplaintCategoryId,
    );

    // Patient info lookup for session enrichment
    const patientLookup = {
      async getPatientInfo(patientId: string, facilityId: string) {
        const patient = await prisma.patient.findFirst({
          where: { id: patientId, facilityId },
          select: { nameEncrypted: true, roomNumber: true, mrn: true },
        });
        if (!patient) return null;
        return {
          name: patient.nameEncrypted,
          room: patient.roomNumber ?? "",
          mrn: patient.mrn,
        };
      },
    };

    // Controller
    const extractionService = new ChecklistExtractionService(prisma);
    const controller = new SessionController(sessionService, patientLookup, extractionService);

    // Routes
    await app.register(buildSessionRoutes(controller, authenticatePlugin));
  };
}
