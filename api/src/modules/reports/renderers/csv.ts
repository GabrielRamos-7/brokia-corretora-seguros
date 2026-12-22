// CSV das exportações (PRD, seção 8.16): csv-stringify, UTF-8 com BOM, separador `;`, fim de linha
// CRLF, decimal com vírgula, datas dd/mm/aaaa e cabeçalhos em pt-BR, para abrir direto no Excel
// pt-BR. Grava em streaming, lote a lote, sem carregar o relatório inteiro na memória.
import { createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { stringify } from 'csv-stringify';
import type { ReportRow } from '@brokia/shared';
import type { ColumnDef } from '../report-definitions.js';
import { csvCell } from './format.js';

/** Escreve as linhas de `batches` em `filePath`; devolve quantas linhas foram gravadas. */
export async function writeCsv(
  filePath: string,
  columns: readonly ColumnDef[],
  batches: AsyncIterable<ReportRow[]>,
): Promise<number> {
  const out = createWriteStream(filePath, { flags: 'wx', mode: 0o600 });
  const csv = stringify({
    bom: true,
    delimiter: ';',
    record_delimiter: 'windows',
    header: true,
    columns: columns.map((column) => ({ key: column.key, header: column.label })),
  });
  const finished = new Promise<void>((resolve, reject) => {
    out.on('finish', resolve);
    out.on('error', reject);
    csv.on('error', reject);
  });
  csv.pipe(out);

  let count = 0;
  for await (const batch of batches) {
    for (const row of batch) {
      const record: Record<string, string> = {};
      for (const column of columns) record[column.key] = csvCell(row[column.key] ?? null, column);
      if (!csv.write(record)) await once(csv, 'drain');
      count += 1;
    }
  }
  csv.end();
  await finished;
  return count;
}
