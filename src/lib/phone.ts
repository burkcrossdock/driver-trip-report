/** Strip formatting. An 11-digit number that starts with 1 becomes 10 digits. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return /^\d{10}$/.test(ten) ? ten : null;
}

export function formatPhone(input: string): string {
  const ten = normalizePhone(input);
  if (!ten) return input.trim();
  return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
}
