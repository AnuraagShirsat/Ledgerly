import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { createWorker, type Worker } from "tesseract.js";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  ExtractTransactionsOutputSchema,
  VerifyTotalsOutputSchema,
  type ExtractedTransaction,
  type ExtractTransactionsOutput,
  type VerifyTotalsOutput,
} from "./schemas.js";

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

interface TextToken {
  x: number;
  y: number;
  str: string;
}

interface ColumnBounds {
  debitX?: number;
  creditX?: number;
  balanceX?: number;
}

function parseDateToIso(text: string): { iso: string; rest: string } | null {
  // DD/MM/YYYY or DD-MM-YYYY
  let m = text.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})\b(.*)$/);
  if (m) {
    return { iso: `${m[3]}-${m[2]}-${m[1]}`, rest: m[4].trim() };
  }
  // DD/MM/YY or DD-MM-YY
  m = text.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{2})\b(.*)$/);
  if (m) {
    return { iso: `20${m[3]}-${m[2]}-${m[1]}`, rest: m[4].trim() };
  }
  // DD MMM YYYY
  m = text.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\b(.*)$/);
  if (m) {
    const mm = MONTHS[m[2].toLowerCase()];
    if (mm) {
      return { iso: `${m[3]}-${mm}-${m[1].padStart(2, "0")}`, rest: m[4].trim() };
    }
  }
  return null;
}

function parseAmount(raw: string): number {
  return Number(raw.replace(/,/g, ""));
}

function extractPayeeAndRef(desc: string): {
  payee: string;
  ref: string | null;
} {
  const vpaMatch = desc.match(/[a-zA-Z0-9._-]+@[a-zA-Z0-9]+/);
  const refMatch = desc.match(/\b(?:Ref\s*)?([A-Z]*\d{6,16})\b/i);

  let payee = desc;
  if (desc.includes("ATM") || desc.includes("CASH WDL") || desc.includes("CSH WDL")) {
    payee = "Cash";
  } else if (desc.startsWith("UPI-") || desc.startsWith("UPI/")) {
    const parts = desc.split(/[-/]/).filter(Boolean);
    // e.g. UPI-SWIGGY-swiggy@ybl or UPI/DR/41120011/METRO RAIL/metro@sbi
    const candidate = parts.find(
      (p) =>
        !/^(UPI|DR|CR|\d{6,})$/i.test(p.trim()) &&
        !p.includes("@")
    );
    if (candidate) payee = candidate.trim();
    else if (vpaMatch) payee = vpaMatch[0];
  }

  return {
    payee: payee.slice(0, 80) || "Unknown",
    ref: refMatch ? refMatch[1] : null,
  };
}

function detectBank(fullText: string): string | null {
  const upper = fullText.toUpperCase();
  if (upper.includes("HDFC")) return "HDFC Bank";
  if (upper.includes("STATE BANK OF INDIA") || upper.includes("SBI")) return "SBI";
  if (upper.includes("ICICI")) return "ICICI Bank";
  if (upper.includes("AXIS")) return "Axis Bank";
  if (upper.includes("KOTAK")) return "Kotak Mahindra Bank";
  return null;
}

function detectDeclaredDebitTotal(fullText: string): number | null {
  const m = fullText.match(/Total\s+(?:Withdrawal|Debit|Debits|Dr)\s*:?\s*(?:Rs\.?|INR|₹)?\s*([\d,]+\.\d{2})/i);
  if (m) return parseAmount(m[1]);
  return null;
}

function parsePositionedPdfLines(tokensByPage: TextToken[][]): {
  lines: Array<{ text: string; tokens: TextToken[] }>;
  columns: ColumnBounds;
} {
  const lines: Array<{ text: string; tokens: TextToken[] }> = [];
  const columns: ColumnBounds = {};

  for (const pageTokens of tokensByPage) {
    // Group by Y within 3pt
    const sorted = [...pageTokens].sort((a, b) => b.y - a.y || a.x - b.x);
    const groups: TextToken[][] = [];
    for (const t of sorted) {
      const last = groups[groups.length - 1];
      if (last && Math.abs(last[0].y - t.y) <= 3) {
        last.push(t);
      } else {
        groups.push([t]);
      }
    }

    for (const g of groups) {
      g.sort((a, b) => a.x - b.x);
      const lineText = g.map((t) => t.str).join(" ").replace(/\s+/g, " ").trim();
      if (!lineText) continue;

      // Check for header row to learn column X positions (ignore Total summary lines)
      const lower = lineText.toLowerCase();
      if (
        columns.debitX === undefined &&
        !lower.startsWith("total") &&
        (lower.includes("withdrawal") || lower.includes("debit")) &&
        (lower.includes("deposit") || lower.includes("credit"))
      ) {
        for (const t of g) {
          const tl = t.str.toLowerCase();
          if (tl.includes("withdrawal") || tl.includes("debit")) columns.debitX = t.x;
          if (tl.includes("deposit") || tl.includes("credit")) columns.creditX = t.x;
          if (tl.includes("closing") || tl.includes("balance") || tl.includes("bal")) columns.balanceX = t.x;
        }
      }

      lines.push({ text: lineText, tokens: g });
    }
  }

  return { lines, columns };
}

function parseTransactionsFromLines(
  lines: Array<{ text: string; tokens?: TextToken[] }>,
  columns: ColumnBounds
): ExtractedTransaction[] {
  const transactions: ExtractedTransaction[] = [];

  // Merge multi-line mobile-card entries (date line followed by desc + amount lines)
  const mergedBlocks: Array<{ text: string; tokens?: TextToken[] }> = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    const dateStart = parseDateToIso(cur.text);
    if (dateStart && dateStart.rest.length === 0) {
      // Mobile card style: date alone on a line, followed by desc and amount
      let combined = cur.text;
      let j = i + 1;
      while (j < lines.length && j <= i + 3) {
        if (parseDateToIso(lines[j].text) || /total\s+(debit|withdrawal)/i.test(lines[j].text)) {
          break;
        }
        combined += " " + lines[j].text;
        j++;
      }
      mergedBlocks.push({ text: combined });
      i = j - 1;
    } else {
      mergedBlocks.push(cur);
    }
  }

  for (const block of mergedBlocks) {
    const line = block.text.trim();
    if (/^total\s+/i.test(line)) continue;

    const dateParsed = parseDateToIso(line);
    if (!dateParsed) continue;

    const { iso, rest } = dateParsed;

    // Try explicit DR/CR tagged amount first (OCR / screenshot / SBI style)
    const explicitAmtMatch = rest.match(/(?:Rs\.?|INR|₹)?\s*([\d,]+\.\d{2})\s*(DR|CR)\b/i);
    if (explicitAmtMatch) {
      const amount = parseAmount(explicitAmtMatch[1]);
      const direction = explicitAmtMatch[2].toUpperCase() === "CR" ? "credit" : "debit";
      const descPart = rest.slice(0, explicitAmtMatch.index).trim() || rest;
      const { payee, ref } = extractPayeeAndRef(descPart);

      if (amount > 0) {
        transactions.push({
          txn_date: iso,
          description_raw: descPart,
          amount,
          direction,
          reference_number: ref,
          payee_raw_name: payee,
          is_uncertain: false,
          uncertain_reason: null,
        });
      }
      continue;
    }

    // Try positioned column tokens (text PDF style)
    if (block.tokens && columns.debitX !== undefined && columns.creditX !== undefined) {
      const numericTokens = block.tokens.filter((t) => /^[\d,]+\.\d{2}$/.test(t.str.trim()));
      if (numericTokens.length >= 2) {
        // Last numeric token is closing balance; preceding one is txn amount
        const amtToken = numericTokens[numericTokens.length - 2];
        const amount = parseAmount(amtToken.str);
        const distToDebit = Math.abs(amtToken.x - columns.debitX);
        const distToCredit = Math.abs(amtToken.x - columns.creditX);
        const direction = distToDebit <= distToCredit ? "debit" : "credit";

        // Description is tokens before ref/amount
        const descTokens = block.tokens.filter(
          (t) =>
            t.x > (block.tokens![0]?.x ?? 0) + 5 &&
            t.x < (columns.debitX! - 80)
        );
        const descRaw = descTokens.map((t) => t.str).join(" ").trim() || rest;
        const { payee, ref } = extractPayeeAndRef(descRaw);

        if (amount > 0) {
          transactions.push({
            txn_date: iso,
            description_raw: descRaw,
            amount,
            direction,
            reference_number: ref,
            payee_raw_name: payee,
            is_uncertain: false,
            uncertain_reason: null,
          });
        }
        continue;
      }
    }

    // Fallback: extract numbers; if /DR/ or /CR/ in description, use that
    const numbers = [...rest.matchAll(/\b([\d,]+\.\d{2})\b/g)].map((m) => parseAmount(m[1]));
    if (numbers.length >= 1) {
      const amount = numbers.length >= 2 ? numbers[numbers.length - 2] : numbers[0];
      const isCredit = /\bCR\b|\/CR\/|CREDIT|DEPOSIT|REFUND/i.test(rest);
      const direction = isCredit ? "credit" : "debit";
      const { payee, ref } = extractPayeeAndRef(rest);
      if (amount > 0) {
        transactions.push({
          txn_date: iso,
          description_raw: rest,
          amount,
          direction,
          reference_number: ref,
          payee_raw_name: payee,
          is_uncertain: true,
          uncertain_reason: "direction inferred without explicit column/DR-CR marker",
        });
      }
    }
  }

  return transactions;
}

export function verifyTotals(
  transactions: ExtractedTransaction[],
  declaredTotal: number | null
): VerifyTotalsOutput {
  const computed = Number(
    transactions
      .filter((t) => t.direction === "debit")
      .reduce((sum, t) => sum + t.amount, 0)
      .toFixed(2)
  );

  if (declaredTotal === null) {
    return VerifyTotalsOutputSchema.parse({
      computed_total_debit: computed,
      totals_match_status: "unverifiable",
      difference: null,
    });
  }

  const diff = Number((computed - declaredTotal).toFixed(2));
  return VerifyTotalsOutputSchema.parse({
    computed_total_debit: computed,
    totals_match_status: Math.abs(diff) < 0.01 ? "matches" : "mismatch",
    difference: diff,
  });
}

async function renderPdfPageToPng(page: pdfjsLib.PDFPageProxy): Promise<Buffer> {
  const viewport = page.getViewport({ scale: 2.0 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext("2d");

  await page.render({
    canvasContext: ctx as unknown as CanvasRenderingContext2D,
    viewport,
    canvas: canvas as unknown as HTMLCanvasElement,
  }).promise;

  return canvas.toBuffer("image/png");
}

export async function readStatementOnDevice(
  filePath: string,
  ocrWorker: Worker
): Promise<{
  extraction: ExtractTransactionsOutput;
  totals: VerifyTotalsOutput;
  mode: "pdf-text" | "pdf-ocr" | "image-ocr";
}> {
  const ext = path.extname(filePath).toLowerCase();
  const fileBytes = new Uint8Array(fs.readFileSync(filePath));

  if (ext === ".pdf") {
    const doc = await pdfjsLib.getDocument({
      data: fileBytes,
      useSystemFonts: true,
      disableFontFace: true,
    }).promise;

    const tokensByPage: TextToken[][] = [];
    let totalChars = 0;

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const pageTokens: TextToken[] = [];
      for (const item of tc.items) {
        if ("str" in item && item.str.trim()) {
          const str = item.str.trim();
          totalChars += str.length;
          pageTokens.push({
            x: item.transform[4],
            y: item.transform[5],
            str,
          });
        }
      }
      tokensByPage.push(pageTokens);
    }

    if (totalChars >= 40) {
      const { lines, columns } = parsePositionedPdfLines(tokensByPage);
      const fullText = lines.map((l) => l.text).join("\n");
      const transactions = parseTransactionsFromLines(lines, columns);
      const declared = detectDeclaredDebitTotal(fullText);
      const extraction = ExtractTransactionsOutputSchema.parse({
        transactions,
        declared_statement_total: declared,
        bank_detected: detectBank(fullText),
      });
      return {
        extraction,
        totals: verifyTotals(extraction.transactions, declared),
        mode: "pdf-text",
      };
    }

    // Scanned PDF: render pages to PNG and OCR locally
    let ocrText = "";
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const pngBuf = await renderPdfPageToPng(page);
      const { data } = await ocrWorker.recognize(pngBuf);
      ocrText += "\n" + data.text;
    }

    const lines = ocrText
      .split(/\r?\n/)
      .map((t) => ({ text: t.trim() }))
      .filter((l) => l.text.length > 0);
    const transactions = parseTransactionsFromLines(lines, {});
    const declared = detectDeclaredDebitTotal(ocrText);
    const extraction = ExtractTransactionsOutputSchema.parse({
      transactions,
      declared_statement_total: declared,
      bank_detected: detectBank(ocrText),
    });
    return {
      extraction,
      totals: verifyTotals(extraction.transactions, declared),
      mode: "pdf-ocr",
    };
  }

  // Image (PNG / JPG)
  const { data } = await ocrWorker.recognize(Buffer.from(fileBytes));
  const lines = data.text
    .split(/\r?\n/)
    .map((t) => ({ text: t.trim() }))
    .filter((l) => l.text.length > 0);
  const transactions = parseTransactionsFromLines(lines, {});
  const declared = detectDeclaredDebitTotal(data.text);
  const extraction = ExtractTransactionsOutputSchema.parse({
    transactions,
    declared_statement_total: declared,
    bank_detected: detectBank(data.text),
  });
  return {
    extraction,
    totals: verifyTotals(extraction.transactions, declared),
    mode: "image-ocr",
  };
}

export async function createLocalOcrWorker(): Promise<Worker> {
  return createWorker("eng");
}
