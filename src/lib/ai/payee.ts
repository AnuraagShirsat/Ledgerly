import {
  IdentifyPayeeOutputSchema,
  type Direction,
  type IdentifyPayeeOutput,
} from "../../types";

const UPI_VPA_REGEX = /\b([a-zA-Z0-9._]{2,}@[a-zA-Z0-9.-]{2,})\b/;
const CASH_WITHDRAWAL_REGEX =
  /\b(?:ATM|CASH\s*WDL|CSH\s*WDL|CASH\s*WITHDRAWAL|ATM\s*WDL|SELF\s*CHQ\s*CASH)\b/i;

/**
 * Extracts a human-friendly display name from a raw bank narration
 * without inventing identifiers.
 */
function deriveDisplayName(
  descriptionRaw: string,
  payeeRawName?: string
): string {
  const candidate = payeeRawName?.trim();
  if (candidate && candidate.length > 0) {
    return candidate;
  }

  if (CASH_WITHDRAWAL_REGEX.test(descriptionRaw)) {
    return "Cash Withdrawal (ATM)";
  }

  // Handle common UPI/IMPS/NEFT slash or hyphen separated narrations
  const parts = descriptionRaw
    .split(/[\/\-|]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  for (const part of parts) {
    if (/^(?:UPI|IMPS|NEFT|RTGS|POS|ECOM|DEBIT|CREDIT|DR|CR)$/i.test(part)) {
      continue;
    }
    if (/^\d{6,}$/.test(part)) {
      continue;
    }
    if (UPI_VPA_REGEX.test(part)) {
      continue;
    }
    return part;
  }

  return descriptionRaw.trim() || "Unknown Payee";
}

/**
 * Identifies a payee from a transaction description (CONTRACT §3.2).
 * Auto-merge is only permitted on an identical UPI ID (VPA) extracted
 * verbatim from description_raw.
 */
export function identifyPayee(
  descriptionRaw: string,
  _direction: Direction,
  payeeRawName?: string
): IdentifyPayeeOutput {
  const isCash = CASH_WITHDRAWAL_REGEX.test(descriptionRaw);
  const vpaMatch = isCash ? null : descriptionRaw.match(UPI_VPA_REGEX);
  const identifier = vpaMatch ? vpaMatch[1].toLowerCase() : null;
  const displayName = deriveDisplayName(descriptionRaw, payeeRawName);

  return IdentifyPayeeOutputSchema.parse({
    identifier,
    display_name: displayName,
    is_cash_withdrawal: isCash,
  });
}

export function identifyPayees(
  rows: ReadonlyArray<{
    description_raw: string;
    direction: Direction;
    payee_raw_name?: string;
  }>
): IdentifyPayeeOutput[] {
  return rows.map((row) =>
    identifyPayee(row.description_raw, row.direction, row.payee_raw_name)
  );
}
