import type { PrismaClient } from "@careprep/db";
import { NotFoundError, ValidationError } from "@careprep/shared";
import type {
  ChecklistExtractionResult,
  ChecklistExtractionSuggestion,
  AnswerType,
} from "@careprep/shared";
import type { ChecklistData, ChecklistQuestion, ResponsesData } from "../types/session.types.js";
import { validateResponse } from "../validators/response-validator.js";

const QUESTION_TYPE_MAP: Record<string, AnswerType> = {
  FREE_TEXT: "text",
  NUMERIC: "number",
  YES_NO: "boolean",
  SELECT: "select",
  MULTI_SELECT: "multi-select",
  TIMESTAMP: "timestamp",
};

interface ExtractInput {
  sessionId: string;
  facilityId: string;
  transcript: string;
  timezone?: string;
  checklistGeneratedAt?: string;
}

interface FlatQuestion {
  sectionTitle: string;
  question: ChecklistQuestion;
}

export class ChecklistExtractionService {
  constructor(private readonly prisma: PrismaClient) {}

  async extract(input: ExtractInput): Promise<ChecklistExtractionResult> {
    const session = await this.prisma.session.findFirst({
      where: { id: input.sessionId, facilityId: input.facilityId },
      select: {
        id: true,
        status: true,
        checklistJson: true,
        responsesJson: true,
      },
    });

    if (!session) throw new NotFoundError("Session", input.sessionId);
    if (session.status !== "IN_PROGRESS") {
      throw new ValidationError(`Session must be in IN_PROGRESS status, currently ${session.status}`);
    }

    const checklist = session.checklistJson as ChecklistData | null;
    if (!checklist) throw new ValidationError("No checklist generated yet");
    if (input.checklistGeneratedAt && checklist.generatedAt !== input.checklistGeneratedAt) {
      throw new ValidationError("Checklist changed after this note was prepared. Refresh before applying suggestions.");
    }

    const responses = (session.responsesJson as ResponsesData | null)?.answers ?? {};
    const transcript = input.transcript.trim();
    const flatQuestions = flattenQuestions(checklist);
    const suggestions: ChecklistExtractionSuggestion[] = [];

    for (const { sectionTitle, question } of flatQuestions) {
      const extraction = extractQuestionValue(question, transcript, input.timezone);
      if (!extraction) continue;

      const validationError = validateResponse(question, extraction.value);
      const existingValue = responses[question.id]?.value ?? null;
      const replacesExisting = existingValue !== null && existingValue !== undefined && existingValue !== "";
      const reviewStatus = validationError
        ? "invalid"
        : replacesExisting
          ? "conflict"
          : extraction.needsReview
            ? "needs_review"
            : "ready";

      suggestions.push({
        id: `${question.id}:${suggestions.length}`,
        questionId: question.id,
        questionText: question.text,
        sectionTitle,
        answerType: QUESTION_TYPE_MAP[question.type] ?? "text",
        proposedValue: extraction.value,
        displayValue: displayValue(extraction.value),
        confidence: extraction.confidence,
        reviewStatus,
        sourceSpan: extraction.sourceSpan,
        rationale: extraction.rationale,
        validationError,
        replacesExisting,
        existingValue,
        defaultSelected: reviewStatus === "ready" && extraction.confidence >= 0.78,
      });
    }

    return {
      sessionId: input.sessionId,
      extractedAt: new Date().toISOString(),
      providerState: "deterministic",
      suggestions: suggestions.sort((a, b) => Number(b.defaultSelected) - Number(a.defaultSelected)),
      unmappedFacts: buildUnmappedFacts(transcript, suggestions),
    };
  }
}

function flattenQuestions(checklist: ChecklistData): FlatQuestion[] {
  return checklist.sections.flatMap((section) =>
    section.questions.map((question) => ({
      sectionTitle: section.title,
      question,
    })),
  );
}

function extractQuestionValue(
  question: ChecklistQuestion,
  transcript: string,
  timezone?: string,
):
  | {
      value: unknown;
      sourceSpan: string;
      rationale: string;
      confidence: number;
      needsReview: boolean;
    }
  | null {
  const lower = transcript.toLowerCase();
  const questionLower = question.text.toLowerCase();
  const keywords = significantWords(questionLower);
  const hasKeyword = keywords.some((word) => lower.includes(word));

  if (!hasKeyword && question.type !== "TIMESTAMP") return null;

  if (question.type === "YES_NO") {
    const negative = new RegExp(`\\b(no|denies|denied|without)\\b.{0,48}${keywords.join("|")}`, "i");
    const positive = new RegExp(`\\b(yes|has|reports|noted|present)\\b.{0,48}${keywords.join("|")}`, "i");
    if (negative.test(transcript)) {
      return {
        value: false,
        sourceSpan: spanAround(transcript, negative),
        rationale: "Detected negative bedside wording.",
        confidence: 0.86,
        needsReview: false,
      };
    }
    if (positive.test(transcript) || hasKeyword) {
      return {
        value: true,
        sourceSpan: spanAround(transcript, positive),
        rationale: "Detected affirmative bedside wording.",
        confidence: positive.test(transcript) ? 0.8 : 0.62,
        needsReview: !positive.test(transcript),
      };
    }
  }

  if (question.type === "NUMERIC") {
    const numberMatch = findNearbyNumber(transcript, keywords);
    if (!numberMatch) return null;
    return {
      value: numberMatch.value,
      sourceSpan: numberMatch.span,
      rationale: "Detected a numeric value near the checklist concept.",
      confidence: 0.78,
      needsReview: false,
    };
  }

  if (question.type === "TIMESTAMP") {
    const timestamp = extractTimestamp(transcript, timezone);
    if (!timestamp) return null;
    return timestamp;
  }

  if (question.type === "SELECT" || question.type === "MULTI_SELECT") {
    const options = question.options ?? [];
    const matched = options.filter((option) => lower.includes(option.toLowerCase()));
    if (matched.length === 0) return null;
    return {
      value: question.type === "MULTI_SELECT" ? matched : matched[0],
      sourceSpan: matched.join(", "),
      rationale: "Matched checklist option text in the dictated note.",
      confidence: 0.82,
      needsReview: false,
    };
  }

  if (question.type === "FREE_TEXT") {
    const sentence = findSentence(transcript, keywords);
    if (!sentence) return null;
    return {
      value: sentence,
      sourceSpan: sentence,
      rationale: "Matched free-text note content to this checklist question.",
      confidence: 0.66,
      needsReview: true,
    };
  }

  return null;
}

function significantWords(text: string): string[] {
  const stop = new Set([
    "what",
    "when",
    "where",
    "with",
    "the",
    "and",
    "or",
    "any",
    "has",
    "was",
    "were",
    "is",
    "are",
    "does",
    "did",
    "patient",
    "resident",
  ]);
  return text
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 3 && !stop.has(word))
    .slice(0, 6);
}

function findNearbyNumber(transcript: string, keywords: string[]) {
  const sentences = splitSentences(transcript);
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    if (!keywords.some((word) => lower.includes(word))) continue;
    const match = sentence.match(/-?\d+(?:\.\d+)?/);
    if (!match) continue;
    return { value: Number(match[0]), span: sentence.trim() };
  }
  return null;
}

function extractTimestamp(transcript: string, timezone?: string) {
  const iso = transcript.match(/\b\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?)?/);
  if (iso) {
    const date = new Date(iso[0]);
    if (!Number.isNaN(date.getTime())) {
      return {
        value: date.toISOString(),
        sourceSpan: iso[0],
        rationale: "Detected explicit date/time in the note.",
        confidence: 0.88,
        needsReview: false,
      };
    }
  }

  const relative = transcript.match(/\b(this morning|today|yesterday|last night|tonight|earlier)\b/i);
  if (!relative) return null;
  const assumed = new Date();
  if (/yesterday|last night/i.test(relative[0])) assumed.setDate(assumed.getDate() - 1);
  if (/morning/i.test(relative[0])) assumed.setHours(8, 0, 0, 0);
  return {
    value: assumed.toISOString(),
    sourceSpan: relative[0],
    rationale: `Relative time requires nurse review${timezone ? ` (${timezone})` : ""}.`,
    confidence: 0.52,
    needsReview: true,
  };
}

function findSentence(transcript: string, keywords: string[]) {
  return (
    splitSentences(transcript).find((sentence) =>
      keywords.some((word) => sentence.toLowerCase().includes(word)),
    )?.trim() ?? null
  );
}

function splitSentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function spanAround(transcript: string, pattern: RegExp) {
  const match = transcript.match(pattern);
  if (!match?.index) return match?.[0] ?? transcript.slice(0, 160);
  return transcript.slice(Math.max(0, match.index - 48), Math.min(transcript.length, match.index + 140)).trim();
}

function displayValue(value: unknown) {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function buildUnmappedFacts(transcript: string, suggestions: ChecklistExtractionSuggestion[]) {
  if (suggestions.length > 0) return [];
  const first = splitSentences(transcript)[0];
  return first ? [first.slice(0, 180)] : [];
}
