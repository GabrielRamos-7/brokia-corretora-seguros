// Gera components/ui/icon-data.ts com o subconjunto das coleções Iconify listado em
// components/ui/icons.ts (PRD, seção 12.2: ícones offline, só os usados).
// Uso: node scripts/generate-icons.mjs (Node 24 importa o .ts diretamente).
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { ICON_NAMES } = await import(pathToFileURL(path.join(root, 'components/ui/icons.ts')).href);

const byPrefix = new Map();
for (const full of ICON_NAMES) {
  const [prefix, name] = full.split(':');
  if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
  byPrefix.get(prefix).push(name);
}

const collections = [];
const missing = [];
for (const [prefix, names] of byPrefix) {
  const source = JSON.parse(
    await readFile(require.resolve(`@iconify-json/${prefix}/icons.json`), 'utf8'),
  );
  const subset = { prefix, icons: {}, width: source.width, height: source.height };
  for (const name of names) {
    let current = name;
    // Aliases apontam para outro ícone (às vezes em cadeia): copia o alvo como o próprio nome.
    const transforms = {};
    while (source.aliases?.[current] && !source.icons[current]) {
      const alias = source.aliases[current];
      for (const key of ['rotate', 'hFlip', 'vFlip']) if (alias[key]) transforms[key] = alias[key];
      current = alias.parent;
    }
    const icon = source.icons[current];
    if (!icon) {
      missing.push(`${prefix}:${name}`);
      continue;
    }
    // O DS desenha os ícones lucide com traço 1.5 (a coleção vem com 2).
    const body =
      prefix === 'lucide'
        ? icon.body.replaceAll('stroke-width="2"', 'stroke-width="1.5"')
        : icon.body;
    subset.icons[name] = { ...icon, body, ...transforms };
  }
  collections.push(subset);
}

if (missing.length > 0) {
  console.error(`Ícones inexistentes nas coleções: ${missing.join(', ')}`);
  process.exit(1);
}

const banner =
  '// ARQUIVO GERADO por scripts/generate-icons.mjs a partir de components/ui/icons.ts.\n' +
  '// NÃO edite à mão.\n' +
  "import type { IconifyJSON } from '@iconify/react/offline';\n\n";
const body = `export const ICON_COLLECTIONS: IconifyJSON[] = ${JSON.stringify(collections)};\n`;
await writeFile(path.join(root, 'components/ui/icon-data.ts'), banner + body);
console.log(`icon-data.ts: ${ICON_NAMES.length} ícones em ${collections.length} coleções.`);
