import type { DomainEvent } from "../event-types.js";
import type { IAuditService } from "../../modules/audit/interfaces/audit-service.interface.js";
import { AuditAction } from "../../modules/audit/types/audit.types.js";
import type { CreateAuditEntry } from "../../modules/audit/types/audit.types.js";

/**
 * Maps ALL domain events to audit log entries.
 * Single handler that unifies all audit sources.
 */
export function createAuditEventHandler(auditService: IAuditService) {
  return async (event: DomainEvent): Promise<void> => {
    const entry = mapEventToAuditEntry(event);
    if (!entry) return;

    // Fail-closed: re-throw so the error-handler plugin returns 503.
    // Swallowing audit write failures would violate HIPAA requirements.
    await auditService.log(entry);
  };
}

function mapEventToAuditEntry(event: DomainEvent): CreateAuditEntry | null {
  switch (event.type) {
    case "AUTH_LOGIN_SUCCESS":
      return {
        userId: event.userId,
        action: AuditAction.LOGIN,
        entityType: "Auth",
        entityId: event.userId,
        ipAddress: event.ipAddress,
        detailsJson: { facilityId: event.facilityId },
      };

    case "AUTH_LOGIN_FAILURE":
      return {
        userId: event.userId,
        action: AuditAction.FAILED_LOGIN,
        entityType: "Auth",
        entityId: event.userId,
        ipAddress: event.ipAddress,
        detailsJson: { reason: event.reason },
      };

    case "AUTH_LOGOUT":
      return {
        userId: event.userId,
        action: AuditAction.LOGOUT,
        entityType: "Auth",
        entityId: event.userId,
        ipAddress: event.ipAddress,
      };

    case "AUTH_MFA_VERIFY":
      return {
        userId: event.userId,
        action: AuditAction.MFA_VERIFY,
        entityType: "Auth",
        entityId: event.userId,
        ipAddress: event.ipAddress,
        detailsJson: { success: event.success },
      };

    case "AUTH_ROLE_CHECK":
      if (!event.granted) {
        return {
          userId: event.userId,
          action: AuditAction.FAILED_ACCESS,
          entityType: "Auth",
          entityId: event.userId,
          ipAddress: event.ipAddress,
          detailsJson: {
            requiredRoles: event.requiredRoles,
            granted: event.granted,
          },
        };
      }
      return null;

    case "PHI_ACCESS":
      return {
        userId: event.userId,
        action: event.action as AuditAction,
        entityType: event.entityType,
        entityId: event.entityId,
        ipAddress: event.ipAddress,
        userAgent: event.userAgent,
        detailsJson: { facilityId: event.facilityId },
      };

    case "EMERGENCY_ACCESS":
      return {
        userId: event.userId,
        action: AuditAction.EMERGENCY_ACCESS,
        entityType: event.entityType,
        entityId: event.entityId,
        ipAddress: event.ipAddress,
        detailsJson: {
          emergencyAccess: true,
          emergencyReason: event.reason,
          facilityId: event.facilityId,
        },
      };

    case "QUESTION_CREATE":
      return {
        userId: event.userId,
        action: AuditAction.CREATE_QUESTION,
        entityType: "QuestionBankItem",
        entityId: event.questionId,
        detailsJson: { category: event.category, facilityId: event.facilityId ?? undefined },
      };

    case "QUESTION_UPDATE":
      return {
        userId: event.userId,
        action: AuditAction.UPDATE_QUESTION,
        entityType: "QuestionBankItem",
        entityId: event.questionId,
        detailsJson: { previousId: event.previousId },
      };

    case "QUESTION_FORK":
      return {
        userId: event.userId,
        action: AuditAction.FORK_QUESTION,
        entityType: "QuestionBankItem",
        entityId: event.newQuestionId,
        detailsJson: { sourceQuestionId: event.sourceQuestionId, facilityId: event.facilityId },
      };

    case "QUESTION_REVIEW":
      return {
        userId: event.userId,
        action: AuditAction.REVIEW_QUESTION,
        entityType: "QuestionBankItem",
        entityId: event.questionId,
        detailsJson: {
          decision: event.decision,
          ...(event.rejectionReason ? { reason: event.rejectionReason } : {}),
        },
      };

    // AUTH_TOKEN_REFRESH and AUTH_REVOCATION: no audit entry needed
    default:
      return null;
  }
}
