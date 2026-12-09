export function getRollingWindowStart(days: number, now = new Date()): Date {
  if (!Number.isInteger(days) || days < 1 || days > 3660) {
    throw new RangeError("Rolling window days must be an integer between 1 and 3,660.");
  }
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export function getCurrentMonthStart(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}
