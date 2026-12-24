import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";

export interface FixtureExpectation {
  file: string;
  kind: "text-pdf" | "scanned-pdf" | "phone-screenshot";
  bankLayout: string;
  expectedDebitRows: number;
  expectedDebitTotal: number;
}

const FIXTURES_DIR = path.resolve("spike", "fixtures");

function buildPdfFromStreams(objects: string[]): Buffer {
  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets: number[] = [0];
  let currentOffset = parts[0].length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(currentOffset);
    const objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    const buf = Buffer.from(objStr, "latin1");
    parts.push(buf);
    currentOffset += buf.length;
  }

  const xrefStart = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}

function escapePdfText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function generateHdfcTextPdf(): FixtureExpectation {
  const lines: Array<{ x: number; y: number; text: string }> = [
    { x: 40, y: 760, text: "HDFC BANK LIMITED - ACCOUNT STATEMENT (SYNTHETIC)" },
    { x: 40, y: 742, text: "Account No: XXXX00001234   Period: 01/12/2026 to 15/12/2026" },
    { x: 40, y: 715, text: "Date" },
    { x: 105, y: 715, text: "Narration" },
    { x: 315, y: 715, text: "Chq/Ref No" },
    { x: 395, y: 715, text: "Withdrawal Amt" },
    { x: 475, y: 715, text: "Deposit Amt" },
    { x: 535, y: 715, text: "Closing Bal" },
  ];

  const rows = [
    { date: "02/12/2026", desc: "UPI-SWIGGY-swiggy@ybl", ref: "409812233445", wd: "349.00", dp: "", bal: "14651.00" },
    { date: "03/12/2026", desc: "UPI-CHAI POINT-chaipoint@okaxis", ref: "409812233490", wd: "85.00", dp: "", bal: "14566.00" },
    { date: "05/12/2026", desc: "NEFT CR-SCHOLARSHIP STIPEND", ref: "NEFT998877", wd: "", dp: "5000.00", bal: "19566.00" },
    { date: "07/12/2026", desc: "UPI-ZOMATO-zomato@icici", ref: "409812233512", wd: "420.50", dp: "", bal: "19145.50" },
    { date: "09/12/2026", desc: "ATM WDL-CAMPUS ATM 04", ref: "ATM000441", wd: "2000.00", dp: "", bal: "17145.50" },
    { date: "12/12/2026", desc: "UPI-RAMESH KIRANA-ramesh.k@paytm", ref: "409812233601", wd: "154.50", dp: "", bal: "16991.00" },
  ];

  let y = 690;
  for (const r of rows) {
    lines.push({ x: 40, y, text: r.date });
    lines.push({ x: 105, y, text: r.desc });
    lines.push({ x: 315, y, text: r.ref });
    if (r.wd) lines.push({ x: 395, y, text: r.wd });
    if (r.dp) lines.push({ x: 475, y, text: r.dp });
    lines.push({ x: 535, y, text: r.bal });
    y -= 22;
  }

  lines.push({ x: 40, y: y - 16, text: "Total Withdrawal: 3,009.00   Total Deposit: 5,000.00" });

  let stream = "BT\n/F1 9 Tf\n";
  for (const l of lines) {
    stream += `1 0 0 1 ${l.x} ${l.y} Tm (${escapePdfText(l.text)}) Tj\n`;
  }
  stream += "ET";

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
  ];

  const outPath = path.join(FIXTURES_DIR, "hdfc_text.pdf");
  fs.writeFileSync(outPath, buildPdfFromStreams(objects));

  return {
    file: outPath,
    kind: "text-pdf",
    bankLayout: "HDFC Bank (text PDF)",
    expectedDebitRows: 5,
    expectedDebitTotal: 3009.0,
  };
}

function generateSbiScannedPdf(): FixtureExpectation {
  const width = 1240;
  const height = 1754;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f9f8f4";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#111111";
  ctx.font = "bold 28px Arial";
  ctx.fillText("STATE BANK OF INDIA - STATEMENT (SYNTHETIC SCAN)", 70, 90);

  ctx.font = "22px Arial";
  ctx.fillText("Txn Date     Description                          Ref No         Debit        Credit      Balance", 70, 155);
  ctx.fillRect(70, 170, 1100, 2);

  const rows = [
    "01-12-2026   UPI/DR/41120011/METRO RAIL/metro@sbi   41120011       60.00 DR                 9940.00",
    "04-12-2026   UPI/DR/41120055/CANTEEN/canteen@ybl    41120055      140.00 DR                 9800.00",
    "06-12-2026   UPI/CR/41120088/PARENT/parent@sbi      41120088                  3000.00 CR   12800.00",
    "10-12-2026   UPI/DR/41120120/BOOKSTORE/books@okhdfc 41120120      499.00 DR                12301.00",
    "14-12-2026   CASH WDL ATM-SBI MAIN BRANCH           ATM99123     1500.00 DR                10801.00",
  ];

  ctx.font = "21px monospace";
  let y = 220;
  for (const row of rows) {
    ctx.fillText(row, 70, y);
    y += 55;
  }

  ctx.font = "bold 22px Arial";
  ctx.fillText("Total Debit: 2,199.00", 70, y + 40);

  const jpegBuf = canvas.toBuffer("image/jpeg", 90);
  const imgHexOrRaw = jpegBuf.toString("latin1");
  const contentStream = `q\n612 0 0 792 0 0 cm\n/Im1 Do\nQ`;

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>",
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuf.length} >>\nstream\n${imgHexOrRaw}\nendstream`,
    `<< /Length ${Buffer.byteLength(contentStream, "latin1")} >>\nstream\n${contentStream}\nendstream`,
  ];

  const outPath = path.join(FIXTURES_DIR, "sbi_scanned.pdf");
  fs.writeFileSync(outPath, buildPdfFromStreams(objects));

  return {
    file: outPath,
    kind: "scanned-pdf",
    bankLayout: "SBI (scanned PDF)",
    expectedDebitRows: 4,
    expectedDebitTotal: 2199.0,
  };
}

function generateIciciScreenshot(): FixtureExpectation {
  const width = 1080;
  const height = 1600;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  // Header bar
  ctx.fillStyle = "#b02a30";
  ctx.fillRect(0, 0, width, 140);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px Arial";
  ctx.fillText("ICICI Mobile - Recent Transactions", 50, 88);

  const items = [
    { date: "11 Dec 2026", desc: "UPI-BIGBASKET-bigbasket@icici Ref 55001122", amt: "Rs 645.00 Dr" },
    { date: "12 Dec 2026", desc: "UPI-UBER INDIA-uber@axisbank Ref 55001133", amt: "Rs 230.00 Dr" },
    { date: "13 Dec 2026", desc: "UPI-FRIEND REFUND-rahul@ybl Ref 55001144", amt: "Rs 300.00 Cr" },
    { date: "14 Dec 2026", desc: "UPI-APOLLO PHARMACY-apollo@okicici Ref 55001155", amt: "Rs 185.00 Dr" },
  ];

  let y = 240;
  for (const item of items) {
    ctx.fillStyle = "#f4f5f7";
    ctx.fillRect(40, y - 50, width - 80, 170);

    ctx.fillStyle = "#444444";
    ctx.font = "24px Arial";
    ctx.fillText(item.date, 70, y);

    ctx.fillStyle = "#111111";
    ctx.font = "bold 26px Arial";
    ctx.fillText(item.desc, 70, y + 48);

    ctx.fillStyle = item.amt.endsWith("Cr") ? "#157347" : "#b02a30";
    ctx.font = "bold 28px Arial";
    ctx.fillText(item.amt, 70, y + 95);

    y += 205;
  }

  ctx.fillStyle = "#111111";
  ctx.font = "bold 28px Arial";
  ctx.fillText("Total Debit: 1,060.00", 50, y + 40);

  const outPath = path.join(FIXTURES_DIR, "icici_screenshot.png");
  fs.writeFileSync(outPath, canvas.toBuffer("image/png"));

  return {
    file: outPath,
    kind: "phone-screenshot",
    bankLayout: "ICICI Mobile (phone screenshot)",
    expectedDebitRows: 3,
    expectedDebitTotal: 1060.0,
  };
}

export function generateAllFixtures(): FixtureExpectation[] {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });
  return [
    generateHdfcTextPdf(),
    generateSbiScannedPdf(),
    generateIciciScreenshot(),
  ];
}
