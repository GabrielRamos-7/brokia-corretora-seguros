// Tema dos PDFs (PRD, seção 8.16), a partir do design system
// (web/design-system/spectra-design-system/spectra-design-system/design-system.html e
// web/app/globals.css): títulos em DM Sans Light com tracking fechado, cabeçalho de tabela em
// caixa-alta semibold forest-600 (como o DataTable), linhas zebradas em forest-50, acento emerald.
import { fileURLToPath } from 'node:url';

/** Tokens de cor do DS usados no PDF. */
export const PDF_COLORS = {
  forest50: '#f2f8f6',
  forest100: '#e1efe8',
  forest200: '#c3ddcf',
  forest400: '#62a386',
  forest600: '#2f6a52',
  forest700: '#265543',
  forest800: '#224437',
  forest950: '#0a1814',
  emerald400: '#34d399',
  emerald600: '#059669',
  danger600: '#e11d48',
  white: '#ffffff',
} as const;

const fontPath = (file: string) =>
  fileURLToPath(new URL(`../../../assets/fonts/${file}`, import.meta.url));

/** DM Sans embutida (TTF estáticos em api/assets/fonts, licença OFL). */
export const PDF_FONTS = {
  light: { name: 'DMSans-Light', path: fontPath('DMSans-Light.ttf') },
  regular: { name: 'DMSans-Regular', path: fontPath('DMSans-Regular.ttf') },
  medium: { name: 'DMSans-Medium', path: fontPath('DMSans-Medium.ttf') },
  semibold: { name: 'DMSans-SemiBold', path: fontPath('DMSans-SemiBold.ttf') },
} as const;

/** Tamanhos (pt) e espaçamentos da página A4 paisagem (842 × 595 pt). */
export const PDF_LAYOUT = {
  margin: 36,
  headerHeight: 34,
  footerHeight: 26,
  logoSize: 15,
  brokerageSize: 9,
  titleSize: 24,
  /** Tracking fechado dos títulos (tracking-tighter ≈ −0,05 em). */
  titleCharSpacing: -0.9,
  subtitleSize: 8.5,
  summaryLabelSize: 7,
  summaryValueSize: 12,
  sectionSize: 13,
  headerCellSize: 6.5,
  /** tracking-widest ≈ 0,1 em. */
  headerCharSpacing: 0.65,
  cellSize: 8,
  rowHeight: 17,
  headerRowHeight: 20,
  cellPaddingX: 6,
  footerSize: 7.5,
} as const;
