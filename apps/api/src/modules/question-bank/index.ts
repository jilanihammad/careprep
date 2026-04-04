import type { FastifyPluginAsync } from "fastify";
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

export const questionBankModule: FastifyPluginAsync = async (app) => {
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

  // Controller
  const controller = new QuestionBankController(
    questionBankService,
    selectionService,
    governanceService,
  );

  // Routes
  await app.register(buildQuestionBankRoutes(controller, authenticatePlugin));
};
