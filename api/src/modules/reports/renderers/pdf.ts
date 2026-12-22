// PDF das exportações (PRD, seção 8.16; D-98: só PDFKit). A4 paisagem, DM Sans embutida, cores do
// design system (shared/pdf/pdf-theme.ts): cabeçalho com o logotipo textual "Brokia" e o nome da
// corretora, título em DM Sans Light, totais, tabela zebrada com forest-50 (cabeçalho repetido a
// cada página), quebras por grupo e rodapé "Página x de y" com a data/hora de geração em
// America/Sao_Paulo. Metadados em `doc.info`; numeração com `bufferPages: true`.
import { createWriteStream } from 'node:fs';
import PDFDocument from 'pdfkit';
import type { ReportColumn, ReportRow, ReportTotals } from '@brokia/shared';
import { PDF_COLORS as C, PDF_FONTS as F, PDF_LAYOUT as L } from '../../../shared/pdf/pdf-theme.js';
import type { ColumnDef } from '../report-definitions.js';
import { isNumeric, pdfCell } from './format.js';

export interface PdfReportInput {
  title: string;
  /** Resumo dos filtros aplicados (uma linha). */
  subtitle: string;
  brokerageName: string;
  generatedAt: Date;
  columns: readonly ColumnDef[];
  rows: readonly ReportRow[];
  totals: ReportTotals;
}

type Doc = PDFKit.PDFDocument;

const generatedAtFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Corta o texto com reticências para caber em `width`. */
function fit(doc: Doc, text: string, width: number): string {
  if (doc.widthOfString(text) <= width) return text;
  let end = text.length;
  while (end > 0 && doc.widthOfString(`${text.slice(0, end)}…`) > width) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

function contentWidth(doc: Doc): number {
  return doc.page.width - L.margin * 2;
}

/** Limite inferior do conteúdo (acima do rodapé). */
function contentBottom(doc: Doc): number {
  return doc.page.height - L.margin - L.footerHeight;
}

function drawPageHeader(doc: Doc, brokerageName: string): void {
  const top = L.margin;
  const left = L.margin;
  const width = contentWidth(doc);
  // Logotipo textual: ponto emerald + "Brokia".
  doc.circle(left + 4, top + 9, 4).fill(C.emerald400);
  doc
    .font(F.semibold.name)
    .fontSize(L.logoSize)
    .fillColor(C.forest950)
    .text('Brokia', left + 13, top, { lineBreak: false, characterSpacing: -0.4 });
  doc.font(F.regular.name).fontSize(L.brokerageSize).fillColor(C.forest600);
  const name = fit(doc, brokerageName, width / 2);
  doc.text(name, left + width - doc.widthOfString(name), top + 4, { lineBreak: false });
  doc
    .moveTo(left, top + L.headerHeight - 8)
    .lineTo(left + width, top + L.headerHeight - 8)
    .lineWidth(0.5)
    .strokeColor(C.forest200)
    .stroke();
  doc.y = top + L.headerHeight;
}

function addPage(doc: Doc, brokerageName: string): void {
  doc.addPage();
  drawPageHeader(doc, brokerageName);
}

/** Garante `height` livre na página; senão abre outra. Devolve true se abriu. */
function ensureSpace(doc: Doc, height: number, brokerageName: string): boolean {
  if (doc.y + height <= contentBottom(doc)) return false;
  addPage(doc, brokerageName);
  return true;
}

function drawTitle(doc: Doc, input: PdfReportInput): void {
  const left = L.margin;
  const top = doc.y + 4;
  doc
    .font(F.light.name)
    .fontSize(L.titleSize)
    .fillColor(C.forest950)
    .text(input.title, left, top, { characterSpacing: L.titleCharSpacing, lineBreak: false });
  doc.font(F.regular.name).fontSize(L.subtitleSize).fillColor(C.forest600);
  doc.text(fit(doc, input.subtitle, contentWidth(doc)), left, top + L.titleSize + 8, {
    lineBreak: false,
  });
  doc.y = top + L.titleSize + 8 + L.subtitleSize + 16;
}

/** Totais em "tiles": rótulo em caixa-alta e valor em DM Sans Medium. */
function drawSummary(doc: Doc, totals: ReportTotals): void {
  const items = totals.summary;
  if (items.length === 0) return;
  const left = L.margin;
  const gap = 8;
  const perRow = Math.min(items.length, 5);
  const tileWidth = (contentWidth(doc) - gap * (perRow - 1)) / perRow;
  const tileHeight = 38;
  // `text()` move o cursor: as posições partem do topo fixo do bloco.
  const top = doc.y;
  items.forEach((item, index) => {
    const col = index % perRow;
    const row = Math.floor(index / perRow);
    const x = left + col * (tileWidth + gap);
    const y = top + row * (tileHeight + gap);
    doc.roundedRect(x, y, tileWidth, tileHeight, 8).fill(C.forest50);
    doc
      .font(F.semibold.name)
      .fontSize(L.summaryLabelSize)
      .fillColor(C.forest600)
      .text(fit(doc, item.label.toUpperCase(), tileWidth - 20), x + 10, y + 8, {
        lineBreak: false,
        characterSpacing: 0.4,
      });
    doc
      .font(F.medium.name)
      .fontSize(L.summaryValueSize)
      .fillColor(C.forest950)
      .text(pdfCell(item.value, item), x + 10, y + 19, { lineBreak: false });
  });
  const rows = Math.ceil(items.length / perRow);
  doc.y = top + rows * tileHeight + (rows - 1) * gap + 18;
}

interface TableColumn {
  column: ReportColumn & { labels?: Record<string, string> };
  x: number;
  width: number;
}

function layoutColumns(
  doc: Doc,
  columns: readonly (ReportColumn & { width?: number; labels?: Record<string, string> })[],
): TableColumn[] {
  const total = columns.reduce((acc, c) => acc + (c.width ?? 1), 0);
  const available = contentWidth(doc);
  let x = L.margin;
  return columns.map((column) => {
    const width = ((column.width ?? 1) / total) * available;
    const result = { column, x, width };
    x += width;
    return result;
  });
}

function drawTableHeader(doc: Doc, layout: TableColumn[]): void {
  const y = doc.y;
  doc.font(F.semibold.name).fontSize(L.headerCellSize).fillColor(C.forest600);
  for (const { column, x, width } of layout) {
    const inner = width - L.cellPaddingX * 2;
    const label = fit(doc, column.label.toUpperCase(), inner);
    const textX = isNumeric(column.kind)
      ? x +
        width -
        L.cellPaddingX -
        doc.widthOfString(label, { characterSpacing: L.headerCharSpacing })
      : x + L.cellPaddingX;
    doc.text(label, textX, y + (L.headerRowHeight - L.headerCellSize) / 2, {
      lineBreak: false,
      characterSpacing: L.headerCharSpacing,
    });
  }
  doc
    .moveTo(L.margin, y + L.headerRowHeight)
    .lineTo(L.margin + contentWidth(doc), y + L.headerRowHeight)
    .lineWidth(0.5)
    .strokeColor(C.forest200)
    .stroke();
  doc.y = y + L.headerRowHeight;
}

function drawRow(doc: Doc, layout: TableColumn[], row: ReportRow, zebra: boolean): void {
  const y = doc.y;
  if (zebra) doc.rect(L.margin, y, contentWidth(doc), L.rowHeight).fill(C.forest50);
  doc.font(F.regular.name).fontSize(L.cellSize);
  for (const { column, x, width } of layout) {
    const raw = row[column.key] ?? null;
    const negative = column.kind === 'money' && raw !== null && Number(raw) < 0;
    doc.fillColor(negative ? C.danger600 : raw === null ? C.forest400 : C.forest950);
    const text = fit(doc, pdfCell(raw, column), width - L.cellPaddingX * 2);
    const textX = isNumeric(column.kind)
      ? x + width - L.cellPaddingX - doc.widthOfString(text)
      : x + L.cellPaddingX;
    doc.text(text, textX, y + (L.rowHeight - L.cellSize) / 2 - 0.5, { lineBreak: false });
  }
  doc.y = y + L.rowHeight;
}

/** Tabela com cabeçalho repetido a cada quebra de página. */
function drawTable(
  doc: Doc,
  columns: readonly (ReportColumn & { width?: number; labels?: Record<string, string> })[],
  rows: readonly ReportRow[],
  brokerageName: string,
): void {
  const layout = layoutColumns(doc, columns);
  ensureSpace(doc, L.headerRowHeight + L.rowHeight, brokerageName);
  drawTableHeader(doc, layout);
  rows.forEach((row, index) => {
    if (ensureSpace(doc, L.rowHeight, brokerageName)) drawTableHeader(doc, layout);
    drawRow(doc, layout, row, index % 2 === 1);
  });
}

function drawSectionTitle(doc: Doc, text: string, brokerageName: string): void {
  ensureSpace(doc, L.sectionSize + 8 + L.headerRowHeight + L.rowHeight * 2, brokerageName);
  doc
    .font(F.light.name)
    .fontSize(L.sectionSize)
    .fillColor(C.forest950)
    .text(text, L.margin, doc.y, { lineBreak: false, characterSpacing: -0.3 });
  doc.y += L.sectionSize + 8;
}

/** Rodapé de todas as páginas, depois do conteúdo (bufferPages). */
function drawFooters(doc: Doc, generatedAt: Date): void {
  const range = doc.bufferedPageRange();
  const generated = `Gerado em ${generatedAtFormat.format(generatedAt).replace(',', ' às')} (horário de Brasília)`;
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    // Escrever abaixo da margem inferior criaria uma página nova: zera a margem só para o rodapé.
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - L.margin - L.footerSize;
    const left = L.margin;
    const width = contentWidth(doc);
    doc
      .moveTo(left, y - 8)
      .lineTo(left + width, y - 8)
      .lineWidth(0.5)
      .strokeColor(C.forest100)
      .stroke();
    doc.font(F.regular.name).fontSize(L.footerSize).fillColor(C.forest600);
    doc.text(generated, left, y, { lineBreak: false });
    const page = `Página ${i - range.start + 1} de ${range.count}`;
    doc.text(page, left + width - doc.widthOfString(page), y, { lineBreak: false });
    doc.page.margins.bottom = bottomMargin;
  }
}

/** Gera o PDF em `filePath`. */
export async function writePdf(filePath: string, input: PdfReportInput): Promise<void> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: L.margin,
    bufferPages: true,
    autoFirstPage: false,
    info: {
      Title: input.title,
      Author: 'Brokia',
      Subject: `${input.title} — ${input.brokerageName}`,
      Creator: 'Brokia',
      Producer: 'Brokia',
      CreationDate: input.generatedAt,
    },
  });
  for (const font of Object.values(F)) doc.registerFont(font.name, font.path);

  const out = createWriteStream(filePath, { flags: 'wx', mode: 0o600 });
  const finished = new Promise<void>((resolve, reject) => {
    out.on('finish', resolve);
    out.on('error', reject);
    doc.on('error', reject);
  });
  doc.pipe(out);

  addPage(doc, input.brokerageName);
  drawTitle(doc, input);
  drawSummary(doc, input.totals);

  if (input.rows.length === 0) {
    doc
      .font(F.regular.name)
      .fontSize(L.cellSize + 1)
      .fillColor(C.forest600)
      .text('Nenhum registro para os filtros escolhidos.', L.margin, doc.y, { lineBreak: false });
    doc.y += 20;
  } else {
    drawTable(doc, input.columns, input.rows, input.brokerageName);
    doc.y += 18;
  }

  for (const breakdown of input.totals.breakdowns) {
    if (breakdown.rows.length === 0) continue;
    drawSectionTitle(doc, breakdown.label, input.brokerageName);
    const columns = breakdown.columns.map((column, index) => ({
      ...column,
      width: index === 0 ? 2.4 : 1,
    }));
    drawTable(doc, columns, breakdown.rows, input.brokerageName);
    doc.y += 18;
  }

  drawFooters(doc, input.generatedAt);
  doc.end();
  await finished;
}
