import type { FastifyRequest, FastifyReply } from "fastify";
import type { IAuthService, IMfaService } from "./interfaces/auth-service.interface.js";
import { loginSchema } from "./dtos/login.dto.js";
import { mfaVerifySchema } from "./dtos/mfa-verify.dto.js";
import { ValidationError } from "@careprep/shared";

export class AuthController {
  constructor(
    private readonly authService: IAuthService,
    private readonly mfaService: IMfaService,
  ) {}

  async login(req: FastifyRequest, reply: FastifyReply) {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid login payload", parsed.error.format());
    }

    const { email, password, facilityId } = parsed.data;
    const body = req.body as { deviceFingerprint?: string };
    const result = await this.authService.login(
      email,
      password,
      facilityId,
      req.ip,
      body.deviceFingerprint,
    );

    if (result.requiresMfa) {
      return reply.status(200).send({ requiresMfa: true, mfaToken: result.mfaToken });
    }

    return reply.status(200).send({
      accessToken: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      expiresIn: 900, // 15 minutes in seconds
    });
  }

  async verifyMfa(req: FastifyRequest, reply: FastifyReply) {
    const parsed = mfaVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid MFA payload", parsed.error.format());
    }

    const { mfaToken, code, backupCode } = parsed.data;
    const body = req.body as { deviceFingerprint?: string };
    const tokens = await this.authService.verifyMfa(
      mfaToken,
      code ?? backupCode ?? "",
      req.ip,
      body.deviceFingerprint,
    );

    return reply.status(200).send({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: 900,
    });
  }

  async setupMfa(req: FastifyRequest, reply: FastifyReply) {
    const user = (req as FastifyRequest & { user: { sub: string } }).user;
    const result = await this.mfaService.setup(user.sub);
    return reply.status(200).send(result);
  }

  async refresh(req: FastifyRequest, reply: FastifyReply) {
    const body = req.body as { refreshToken?: string; facilityId?: string };
    if (!body.refreshToken) {
      throw new ValidationError("refreshToken is required");
    }

    const tokens = await this.authService.refresh(body.refreshToken, req.ip, body.facilityId);

    return reply.status(200).send({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: 900,
    });
  }

  async logout(req: FastifyRequest, reply: FastifyReply) {
    const body = req.body as { refreshToken?: string };
    const user = (req as FastifyRequest & { user: { sub: string } }).user;
    const authHeader = req.headers.authorization ?? "";
    const accessToken = authHeader.replace("Bearer ", "");

    if (!body.refreshToken) {
      throw new ValidationError("refreshToken is required");
    }

    await this.authService.logout(accessToken, body.refreshToken, user.sub, req.ip);
    return reply.status(204).send();
  }

  async adminResetMfa(req: FastifyRequest, reply: FastifyReply) {
    const user = (req as FastifyRequest & { user: { sub: string; role: string; fid: string } })
      .user;
    const params = req.params as { userId?: string };
    if (!params.userId) {
      throw new ValidationError("userId param is required");
    }

    await this.authService.adminResetMfa(params.userId, user.sub, user.role, user.fid);
    return reply.status(204).send();
  }
}
