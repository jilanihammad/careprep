import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { prisma } from "@careprep/db";
import { QuestionBankRepository } from "./repositories/question-bank.repository.js";
import { QuestionBankService } from "./services/question-bank.service.js";
import { QuestionSelectionService } from "./services/question-selection.service.js";
import { GovernanceService } from "./services/governance.service.js";
import { QuestionBankController } from "./question-bank.controller.js";
import { buildQuestionBankRoutes } from "./question-bank.routes.js";
import { buildAuthenticatePlugin } from "../../plugins/authenticate.js";
import { JwtService } from "../auth/services/jwt.service.js";
import { InMemoryTokenDenylist } from "../../plugins/token-denylist.js";
import { globalEventBus } from "../../events/event-bus.js";

/**
 * Wrapped with fastify-plugin to break encapsulation so the
 * questionSelectionService decoration propagates to sibling scopes.
 */
const questionBankModulePlugin: FastifyPluginAsync = async (app) => {
  // --- DI Wiring ---
  const jwtSecret = process.env.JWT_SECRET ?? "dev-secret-change-me";
  const jwtService = new JwtService({ secret: jwtSecret });
  const tokenDenylist = new InMemoryTokenDenylist();
  const authenticatePlugin = buildAuthenticatePlugin(jwtService, tokenDenylist);

  // Repository (ONLY place with Prisma queries)
  const repo = new QuestionBankRepository(prisma);

  // Services (depend on interfaces, not implementations)
  const questionBankService = new QuestionBankService(repo, globalEventBus);
  const selectionService = new QuestionSelectionService(repo);
  const governanceService = new GovernanceService(repo, globalEventBus);

  // Decorate so other modules (e.g. session) can access questionSelectionService
  app.decorate("questionSelectionService", selectionService);

  // Categories lookup for complaint category selector
  const categoriesLookup = {
    async listCategories() {
      const rows = await prisma.complaintCategory.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, label: true, code: true },
      });
      return rows;
    },
  };

  // Controller
  const controller = new QuestionBankController(
    questionBankService,
    selectionService,
    governanceService,
    categoriesLookup,
  );

  // Routes — apply /api/v1 prefix here since this module registers at root
  // to allow its decorations to propagate to sibling scopes.
  await app.register(buildQuestionBankRoutes(controller, authenticatePlugin), {
    prefix: "/api/v1",
  });
};

export const questionBankModule = fp(questionBankModulePlugin, {
  name: "question-bank-module",
});

// Fastify type augmentation
declare module "fastify" {
  interface FastifyInstance {
    questionSelectionService: QuestionSelectionService;
  }
}
