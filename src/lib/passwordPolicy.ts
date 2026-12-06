export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_UTF8_BYTES = 72;

export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return "Password must be at least 12 characters long.";
  }
  if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX_UTF8_BYTES) {
    return "Password must not exceed 72 UTF-8 bytes.";
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must contain uppercase, lowercase, and a number.";
  }
  return null;
}
