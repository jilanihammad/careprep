import type { SessionStatus } from "@careprep/db";
import { ValidationError } from "@careprep/shared";
import { isValidTransition, getValidTransitions } from "../validators/state-transition.js";

/**
 * Session state machine service.
 *
 * Valid transitions:
 *   IN_PROGRESS → READY → COMPLETED
 *   IN_PROGRESS → ABANDONED
 *
 * No other transitions are permitted.
 */
export class StateMachineService {
  /**
   * Validates and returns the target status if the transition is valid.
   * Throws ValidationError if the transition is not allowed.
   */
  validateTransition(currentStatus: SessionStatus, targetStatus: string): string {
    if (!isValidTransition(currentStatus, targetStatus)) {
      const allowed = getValidTransitions(currentStatus);
      const msg =
        allowed.length > 0
          ? `Cannot transition from ${currentStatus} to ${targetStatus}. Allowed: ${allowed.join(", ")}`
          : `No transitions allowed from ${currentStatus}`;
      throw new ValidationError(msg);
    }
    return targetStatus;
  }

  /**
   * Returns whether the session is in a terminal state.
   */
  isTerminal(status: SessionStatus): boolean {
    return status === "COMPLETED" || status === "ABANDONED";
  }
}
