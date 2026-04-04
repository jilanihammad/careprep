/** Basic breach dictionary of the most commonly leaked passwords */
const BREACH_DICTIONARY = new Set([
  "password",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "password1",
  "iloveyou",
  "sunshine1",
  "princess1",
  "football1",
  "charlie1",
  "trustno1",
  "letmein1",
  "abc12345",
  "monkey123",
  "master12",
  "dragon12",
  "welcome1",
  "login123",
  "admin123",
  "password123",
  "careprep1",
]);

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
}

export function validatePassword(password: string): PasswordValidationResult {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push("Password must be at least 8 characters");
  }

  if (password.length > 128) {
    errors.push("Password must be at most 128 characters");
  }

  if (BREACH_DICTIONARY.has(password.toLowerCase())) {
    errors.push("Password is too common and may have been compromised");
  }

  return { valid: errors.length === 0, errors };
}
