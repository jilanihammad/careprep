export type LLMProviderErrorCode =
  | "missing_api_key"
  | "invalid_api_key"
  | "provider_error"
  | "timeout"
  | "invalid_response"
  | "unsupported_capability";

export class LLMProviderError extends Error {
  constructor(
    readonly code: LLMProviderErrorCode,
    message: string,
    readonly provider: string,
  ) {
    super(message);
    this.name = "LLMProviderError";
  }
}

export function isLLMProviderError(error: unknown): error is LLMProviderError {
  return error instanceof LLMProviderError;
}
