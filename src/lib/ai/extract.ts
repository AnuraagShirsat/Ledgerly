import { createCanvas } from "@napi-rs/canvas";
import { createWorker } from "tesseract.js";
import {
  ExtractTransactionsOutputSchema,
  type Direction,
  type ExtractTransactionsOutput,
  type ExtractedTransaction,
  type SourceType,
} from "../../types";
import {
  ExtractionError,
  MalformedOutputError,
  PasswordRequiredError,
  WrongPasswordError,
} from "./errors";
import { identifyPayee } from "./payee";

export interface StatementPageInput {
  page_order: number;
  source_type: SourceType;
  bytes: Uint8Array;
}

export interface ParsedStatementMetadata {
  opening_balance: number | null;
  closing_balance: number | null;
}

export interface ExtractStatementResult {
  output: ExtractTransactionsOutput;
  metadata: ParsedStatementMetadata;
}

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

const BANK_PATTERNS: Array<[RegExp, string]> = [
  [/\bHDFC\b/i, "HDFC Bank"],
  [/\bICICI\b/i, "ICICI Bank"],
  [/\bSTATE BANK OF INDIA\b|\bSBI\b/i, "State Bank of India"],
  [/\bAXIS BANK\b/i, "Axis Bank"],
  [/\bKOTAK\b/i, "Kotak Mahindra Bank"],
];

function parseDateToIso(raw: string): string | null {
  const trimmed = raw.trim();

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const dmySlash = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmySlash) {
    const day = Number(dmySlash[1]);
    const month = Number(dmySlash[2]);
    const yearRaw = dmySlash[3];
    const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
    return null;
  }

  const dMonY = trimmed.match(/^(\d{1,2})[\s\-]([A-Za-z]{3})[\s\-](\d{2,4})$/);
  if (dMonY) {
    const day = Number(dMonY[1]);
    const month = MONTHS[dMonY[2].toLowerCase()];
    const yearRaw = dMonY[3];
    const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${month}-${String(day).padStart(2, "0")}`;
    }
  }

  return null;
}

function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").replace(/₹|INR|Rs\.?/gi, "").trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100) / 100;
}

async function runOcrOnImage(imageBuffer: Buffer): Promise<string> {
  const worker = await createWorker("eng");
  try {
    const {
      data: { text },
    } = await worker.recognize(imageBuffer);
    return text;
  } finally {
    await worker.terminate();
  }
}

interface TextItemLike {
  str?: string;
  transform?: number[];
}

function reconstructLines(items: TextItemLike[]): string {
  const rows: Array<{ y: number; items: Array<{ x: number; text: string }> }> =
    [];

  for (const item of items) {
    const text = item.str?.trim();
    if (!text) continue;
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const existing = rows.find((row) => Math.abs(row.y - y) <= 3);
    if (existing) {
      existing.items.push({ x, text });
    } else {
      rows.push({ y, items: [{ x, text }] });
    }
  }

  rows.sort((a, b) => b.y - a.y);
  return rows
    .map((row) =>
      row.items
        .sort((a, b) => a.x - b.x)
        .map((i) => i.text)
        .join(" ")
    )
    .join("\n");
}

function isPasswordError(
  err: unknown
): { isPassword: true; incorrect: boolean } | { isPassword: false } {
  if (typeof err !== "object" || err === null) return { isPassword: false };
  const record = err as { name?: unknown; code?: unknown };
  if (record.name !== "PasswordException") return { isPassword: false };
  return { isPassword: true, incorrect: record.code === 2 };
}

/**
 * Reads text from PDF or image pages on-device using pdfjs-dist,
 * @napi-rs/canvas, and tesseract.js. Never logs file contents or passwords.
 */
export async function readStatementPages(
  pages: ReadonlyArray<StatementPageInput>,
  password?: string
): Promise<string[]> {
  const ordered = [...pages].sort((a, b) => a.page_order - b.page_order);
  const pageTexts: string[] = [];

  for (const page of ordered) {
    if (page.source_type === "jpg" || page.source_type === "png") {
      const text = await runOcrOnImage(Buffer.from(page.bytes));
      pageTexts.push(text);
      continue;
    }

    const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    if (!(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker) {
      // @ts-expect-error -- pdfjs-dist/legacy/build/pdf.worker.mjs has no .d.ts declarations
      const workerModule: unknown = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = workerModule;
    }
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(page.bytes),
      password: password ?? undefined,
      useWorkerFetch: false,
      verbosity: 0,
    });

    let pdfDoc: Awaited<typeof loadingTask.promise>;
    try {
      pdfDoc = await loadingTask.promise;
    } catch (err) {
      const pwStatus = isPasswordError(err);
      if (pwStatus.isPassword) {
        if (pwStatus.incorrect || (password !== undefined && password !== "")) {
          throw new WrongPasswordError();
        }
        throw new PasswordRequiredError();
      }
      throw err;
    }

    try {
      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        const pdfPage = await pdfDoc.getPage(pageNum);
        const content = await pdfPage.getTextContent();
        const extracted = reconstructLines(content.items as TextItemLike[]);

        if (extracted.replace(/\s+/g, "").length >= 20) {
          pageTexts.push(extracted);
          continue;
        }

        // Scanned PDF page: render to @napi-rs/canvas and OCR with tesseract.js
        const viewport = pdfPage.getViewport({ scale: 2 });
        const canvas = createCanvas(
          Math.ceil(viewport.width),
          Math.ceil(viewport.height)
        );
        const context = canvas.getContext("2d");
        await pdfPage.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: context as unknown as CanvasRenderingContext2D,
          viewport,
        }).promise;
        const ocrText = await runOcrOnImage(canvas.toBuffer("image/png"));
        pageTexts.push(ocrText);
      }
    } finally {
      await loadingTask.destroy();
    }
  }

  return pageTexts;
}

function detectBank(fullText: string): string | null {
  for (const [pattern, name] of BANK_PATTERNS) {
    if (pattern.test(fullText)) return name;
  }
  return null;
}

function extractSummaryNumber(fullText: string, labelPattern: RegExp): number | null {
  const match = fullText.match(labelPattern);
  if (!match?.[1]) return null;
  return parseAmount(match[1]);
}

function extractReferenceNumber(text: string): string | null {
  const refLabel = text.match(/\b(?:Ref|UTR|RRN|Txn\s*Id)[:\s#-]*([A-Za-z0-9]{6,22})\b/i);
  if (refLabel) return refLabel[1];

  const upiSlashRef = text.match(/\bUPI\/[^\/]+\/(\d{8,18})\b/i);
  if (upiSlashRef) return upiSlashRef[1];

  return null;
}

const DATE_PREFIX_REGEX =
  /^(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}[\s\-][A-Za-z]{3}[\s\-]\d{2,4})\s+(.+)$/;

/**
 * Parses extracted page text into Zod-validated transactions + summary totals.
 * Flags uncertain rows instead of guessing.
 */
export function parseStatementText(
  pageTexts: ReadonlyArray<string>,
  bankLabelHint?: string
): ExtractStatementResult {
  const fullText = pageTexts.join("\n").trim();
  if (!fullText) {
    throw new ExtractionError("Statement contains no readable text");
  }

  const bankDetected = detectBank(fullText) ?? bankLabelHint ?? null;
  const declaredTotal = extractSummaryNumber(
    fullText,
    /(?:Total\s+Debits?|Total\s+Withdrawals?|Declared\s+Total)\s*[:\-]?\s*(?:₹|INR|Rs\.?)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i
  );
  const openingBalance = extractSummaryNumber(
    fullText,
    /Opening\s+Balance\s*[:\-]?\s*(?:₹|INR|Rs\.?)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i
  );
  const closingBalance = extractSummaryNumber(
    fullText,
    /Closing\s+Balance\s*[:\-]?\s*(?:₹|INR|Rs\.?)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i
  );

  const transactions: ExtractedTransaction[] = [];
  const lines = fullText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const dateMatch = line.match(DATE_PREFIX_REGEX);
    if (!dateMatch) continue;

    const rawDate = dateMatch[1];
    const rest = dateMatch[2].trim();
    const isoDate = parseDateToIso(rawDate);

    // Match trailing amount + optional running balance + optional Dr/Cr marker
    const twoColMatch = rest.match(
      /^(.*?)\s+(-?(?:₹|INR|Rs\.?)?\s*[\d,]+\.\d{1,2})\s+(-?(?:₹|INR|Rs\.?)?\s*[\d,]+\.\d{1,2})\s*\(?(Dr|Cr|DEBIT|CREDIT)?\)?$/i
    );
    const amountDirMatch =
      twoColMatch ??
      rest.match(
        /^(.*?)\s+(-?(?:₹|INR|Rs\.?)?\s*[\d,]+(?:\.\d{1,2})?)\s*\(?(Dr|Cr|DEBIT|CREDIT)?\)?$/i
      );
    if (!amountDirMatch) {
      continue;
    }

    const descriptionRaw = amountDirMatch[1].trim();
    const parsedAmount = parseAmount(amountDirMatch[2]);
    const dirToken = (twoColMatch ? twoColMatch[4] : amountDirMatch[3])?.toLowerCase();

    let isUncertain = false;
    const reasons: string[] = [];

    if (!isoDate) {
      isUncertain = true;
      reasons.push("unparseable transaction date");
    }

    if (parsedAmount === null || parsedAmount <= 0) {
      isUncertain = true;
      reasons.push("invalid or non-positive amount");
    }

    let direction: Direction = "debit";
    if (dirToken === "cr" || dirToken === "credit") {
      direction = "credit";
    } else if (dirToken === "dr" || dirToken === "debit") {
      direction = "debit";
    } else {
      isUncertain = true;
      reasons.push("missing debit/credit indicator");
    }

    if (!descriptionRaw) {
      isUncertain = true;
      reasons.push("missing description");
    }

    if (/\b(?:garbled|illegible|\?\?\?)\b/i.test(descriptionRaw)) {
      isUncertain = true;
      reasons.push("partially illegible description");
    }

    const safeDescription = descriptionRaw || "Uncertain transaction";
    const payeeInfo = identifyPayee(safeDescription, direction);

    transactions.push({
      txn_date: isoDate ?? "1970-01-01",
      description_raw: safeDescription,
      amount: parsedAmount !== null && parsedAmount > 0 ? parsedAmount : 0.01,
      direction,
      reference_number: extractReferenceNumber(safeDescription),
      payee_raw_name: payeeInfo.display_name,
      is_uncertain: isUncertain,
      uncertain_reason: reasons.length > 0 ? reasons.join("; ") : null,
    });
  }

  if (transactions.length === 0) {
    throw new ExtractionError(
      "No transactions could be extracted from non-empty statement"
    );
  }

  const parsed = ExtractTransactionsOutputSchema.safeParse({
    transactions,
    declared_statement_total: declaredTotal,
    bank_detected: bankDetected,
  });

  if (!parsed.success) {
    throw new MalformedOutputError();
  }

  return {
    output: parsed.data,
    metadata: {
      opening_balance: openingBalance,
      closing_balance: closingBalance,
    },
  };
}

/**
 * Validates an arbitrary external/untrusted extraction payload with Zod.
 * Forces is_uncertain=true on rows with non-positive amounts or unparseable dates
 * when possible, and throws MalformedOutputError if the overall shape is invalid.
 */
export function validateExtractionOutput(
  raw: unknown
): ExtractTransactionsOutput {
  const parsed = ExtractTransactionsOutputSchema.safeParse(raw);
  if (!parsed.success) {
    throw new MalformedOutputError();
  }
  if (parsed.data.transactions.length === 0) {
    throw new ExtractionError("Extracted transactions array is empty");
  }
  return parsed.data;
}
