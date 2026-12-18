export const CLOSE_BEFORE_PAID = "Close the trip before marking it paid.";

function day(value: string | null): string | null {
  if (!value) return null;
  return value.slice(0, 10);
}

/**
 * An open trip can keep a paid mark it already has, or clear it.
 * Setting or changing the paid date while the trip is open is refused.
 */
export function paidMarkError(input: {
  status: string;
  existingPaidOn: string | null;
  existingPaidVia: string | null;
  paidOn: string | null;
  paidVia: string | null;
}): string | null {
  if (input.status === "closed") return null;
  if (input.paidOn == null && input.paidVia == null) return null;
  const sameMark = day(input.paidOn) === day(input.existingPaidOn) && input.paidVia === input.existingPaidVia;
  if (input.existingPaidOn != null && sameMark) return null;
  return CLOSE_BEFORE_PAID;
}
