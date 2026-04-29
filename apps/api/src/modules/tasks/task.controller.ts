import type { FastifyReply, FastifyRequest } from "fastify";
import { ValidationError } from "@careprep/shared";
import type { TaskService } from "./task.service.js";
import {
  cancelTaskSchema,
  createTaskSchema,
  taskListQuerySchema,
  updateTaskSchema,
} from "./dtos/task.dto.js";

type TaskParams = { id: string };
type SessionParams = { id: string };

export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  async list(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const parsed = taskListQuerySchema.safeParse(request.query ?? {});
    if (!parsed.success) throw new ValidationError("Invalid task query", parsed.error.flatten());
    const tasks = await this.taskService.list({
      ...parsed.data,
      facilityId: request.user.fid,
    });
    await reply.send({ tasks });
  }

  async create(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const parsed = createTaskSchema.safeParse(request.body ?? {});
    if (!parsed.success) throw new ValidationError("Invalid follow-up task", parsed.error.flatten());
    const task = await this.taskService.create({
      ...parsed.data,
      facilityId: request.user.fid,
      userId: request.user.sub,
    });
    await reply.status(201).send(task);
  }

  async update(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as TaskParams;
    const parsed = updateTaskSchema.safeParse(request.body ?? {});
    if (!parsed.success) throw new ValidationError("Invalid follow-up task", parsed.error.flatten());
    const task = await this.taskService.update(id, request.user.fid, parsed.data);
    await reply.send(task);
  }

  async complete(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as TaskParams;
    const task = await this.taskService.complete(id, request.user.fid, request.user.sub);
    await reply.send(task);
  }

  async cancel(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as TaskParams;
    const parsed = cancelTaskSchema.safeParse(request.body ?? {});
    if (!parsed.success) throw new ValidationError("Invalid cancellation", parsed.error.flatten());
    const task = await this.taskService.cancel(
      id,
      request.user.fid,
      request.user.sub,
      parsed.data.reason,
    );
    await reply.send(task);
  }

  async suggestions(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const suggestions = await this.taskService.suggestions(id, request.user.fid);
    await reply.send({ suggestions });
  }
}
