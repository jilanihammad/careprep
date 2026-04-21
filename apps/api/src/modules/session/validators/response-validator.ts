import type { ChecklistQuestion } from "../types/session.types.js";

/**
 * Validates a response value against the expected answer type of a question.
 * Returns null if valid, or an error message string if invalid.
 */
export function validateResponse(
  question: ChecklistQuestion,
  value: unknown,
  skipped?: boolean,
): string | null {
  // Skipped responses are always valid
  if (skipped) return null;

  if (value === null || value === undefined) {
    return question.required ? "Required question must have a value" : null;
  }

  switch (question.type) {
    case "FREE_TEXT":
      if (typeof value !== "string") return "FREE_TEXT answer must be a string";
      if (question.required && value.trim().length === 0) {
        return "Required FREE_TEXT answer cannot be empty";
      }
      return null;

    case "YES_NO":
      if (typeof value !== "boolean") return "YES_NO answer must be a boolean";
      return null;

    case "NUMERIC":
      if (typeof value !== "number") return "NUMERIC answer must be a number";
      if (!Number.isFinite(value)) return "NUMERIC answer must be finite";
      return null;

    case "MULTI_SELECT":
      if (!Array.isArray(value)) return "MULTI_SELECT answer must be an array";
      if (!value.every((v) => typeof v === "string")) {
        return "MULTI_SELECT values must all be strings";
      }
      return null;

    case "SELECT":
      if (typeof value !== "string") return "SELECT answer must be a string";
      if (question.options && question.options.length > 0 && !question.options.includes(value)) {
        return "SELECT answer must match one of the provided options";
      }
      return null;

    case "TIMESTAMP":
      if (typeof value !== "string") return "TIMESTAMP answer must be a string";
      if (Number.isNaN(Date.parse(value))) return "TIMESTAMP answer must be a valid date";
      return null;

    default:
      return null;
  }
}
