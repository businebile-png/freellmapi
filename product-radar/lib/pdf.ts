/**
 * Small PDF writer on top of pdf-lib with the standard Helvetica fonts.
 * Standard fonts only encode WinAnsi, so text goes through winAnsiSafe().
 */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

const WIN_ANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
const REPLACEMENTS: Record<string, string> = {
  " ": " ",
  " ": " ",
  " ": " ",
  "≥": ">=",
  "≤": "<=",
  "→": "->",
  "−": "-",
};

export function winAnsiSafe(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === "\n") out += ch;
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.includes(ch)) out += ch;
    else out += REPLACEMENTS[ch] ?? "?";
  }
  return out;
}

const COLORS = {
  text: rgb(0.1, 0.12, 0.17),
  muted: rgb(0.38, 0.42, 0.5),
  accent: rgb(0.14, 0.38, 0.85),
  rule: rgb(0.85, 0.87, 0.91),
  warning: rgb(0.62, 0.38, 0.02),
};

export type Tone = keyof typeof COLORS;

export class PdfWriter {
  private page!: PDFPage;
  private y = 0;
  private readonly margin = 50;
  private readonly width = 595.28;
  private readonly height = 841.89;

  private constructor(
    private readonly doc: PDFDocument,
    private readonly font: PDFFont,
    private readonly bold: PDFFont,
    private readonly footerLabel: string,
  ) {
    this.addPage();
  }

  static async create(title: string, footerLabel: string): Promise<PdfWriter> {
    const doc = await PDFDocument.create();
    doc.setTitle(winAnsiSafe(title));
    doc.setCreator("PRODUCT RADAR");
    doc.setProducer("PRODUCT RADAR");
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    return new PdfWriter(doc, font, bold, footerLabel);
  }

  private addPage() {
    this.page = this.doc.addPage([this.width, this.height]);
    this.y = this.height - this.margin;
  }

  private get contentWidth() {
    return this.width - this.margin * 2;
  }

  private ensure(space: number) {
    if (this.y - space < this.margin + 20) this.addPage();
  }

  private wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const paragraph of winAnsiSafe(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/ +/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) line = candidate;
        else {
          if (line) lines.push(line);
          line = word;
          while (font.widthOfTextAtSize(line, size) > maxWidth && line.length > 1) {
            let cut = line.length - 1;
            while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > maxWidth) cut -= 1;
            lines.push(line.slice(0, cut));
            line = line.slice(cut);
          }
        }
      }
      lines.push(line);
    }
    return lines;
  }

  title(text: string) {
    this.text(text, { size: 20, bold: true });
    this.y -= 4;
  }

  heading(text: string) {
    this.ensure(40);
    this.y -= 10;
    this.text(text, { size: 13, bold: true, tone: "accent" });
    this.page.drawLine({
      start: { x: this.margin, y: this.y + 4 },
      end: { x: this.width - this.margin, y: this.y + 4 },
      thickness: 0.6,
      color: COLORS.rule,
    });
    this.y -= 6;
  }

  text(text: string, options: { size?: number; bold?: boolean; tone?: Tone; indent?: number } = {}) {
    const size = options.size ?? 10;
    const font = options.bold ? this.bold : this.font;
    const indent = options.indent ?? 0;
    const lineHeight = size * 1.35;
    for (const line of this.wrap(text, font, size, this.contentWidth - indent)) {
      this.ensure(lineHeight);
      this.y -= lineHeight;
      this.page.drawText(line, { x: this.margin + indent, y: this.y, size, font, color: COLORS[options.tone ?? "text"] });
    }
  }

  bullet(text: string, tone: Tone = "text") {
    const size = 10;
    const lines = this.wrap(text, this.font, size, this.contentWidth - 14);
    lines.forEach((line, index) => {
      this.ensure(size * 1.35);
      this.y -= size * 1.35;
      if (index === 0) this.page.drawText("-", { x: this.margin + 2, y: this.y, size, font: this.font, color: COLORS.muted });
      this.page.drawText(line, { x: this.margin + 14, y: this.y, size, font: this.font, color: COLORS[tone] });
    });
  }

  spacer(height = 8) {
    this.y -= height;
  }

  /** Simple table; widths are fractions of the content width. */
  table(headers: string[], rows: string[][], widths: number[]) {
    const size = 9;
    const lineHeight = size * 1.3;
    const columns = widths.map((w) => w * this.contentWidth);
    const drawRow = (cells: string[], bold: boolean) => {
      const font = bold ? this.bold : this.font;
      const wrapped = cells.map((cell, i) => this.wrap(cell, font, size, columns[i] - 6));
      const height = Math.max(...wrapped.map((w) => w.length)) * lineHeight + 4;
      this.ensure(height);
      let x = this.margin;
      wrapped.forEach((lines, i) => {
        lines.forEach((line, li) => {
          this.page.drawText(line, { x: x + 2, y: this.y - (li + 1) * lineHeight, size, font, color: bold ? COLORS.muted : COLORS.text });
        });
        x += columns[i];
      });
      this.y -= height;
      this.page.drawLine({ start: { x: this.margin, y: this.y + 1 }, end: { x: this.width - this.margin, y: this.y + 1 }, thickness: 0.4, color: COLORS.rule });
    };
    drawRow(headers, true);
    for (const row of rows) drawRow(row, false);
    this.y -= 4;
  }

  async save(): Promise<Uint8Array> {
    const pages = this.doc.getPages();
    pages.forEach((page, index) => {
      const label = winAnsiSafe(`${this.footerLabel}   Page ${index + 1} / ${pages.length}`);
      page.drawText(label, { x: this.margin, y: 28, size: 8, font: this.font, color: COLORS.muted });
    });
    return this.doc.save();
  }
}
