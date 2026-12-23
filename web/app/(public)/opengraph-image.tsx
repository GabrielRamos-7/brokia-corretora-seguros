// Imagem do Open Graph da landing (PRD, seção 12.4): gerada no build, 1200×630. As cores vêm dos
// tokens de app/globals.css (o ÚNICO lugar com valores do tema), lidos do arquivo no build.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cacheLife } from 'next/cache';
import { ImageResponse } from 'next/og';
import { SITE_TITLE } from '@/lib/site';

export const alt = SITE_TITLE;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

async function themeColors(): Promise<Record<string, string>> {
  'use cache';
  cacheLife('max');
  const css = await readFile(join(process.cwd(), 'app/globals.css'), 'utf8');
  return Object.fromEntries(
    [...css.matchAll(/--color-([a-z]+-\d+|white):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
  );
}

/** Token hex → rgba com opacidade (o Satori não lê variáveis CSS). */
function alpha(hex: string | undefined, opacity: number): string {
  const value = (hex ?? '').replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) || 0);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export default async function OpengraphImage() {
  const c = await themeColors();
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '72px 80px',
        backgroundColor: c['forest-950'],
        backgroundImage: `radial-gradient(circle at 85% 10%, ${alpha(c['emerald-500'], 0.28)}, transparent 55%), radial-gradient(circle at 10% 100%, ${alpha(c['emerald-900'], 0.6)}, transparent 50%)`,
        color: c.white,
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: alpha(c['emerald-500'], 0.12),
            border: `2px solid ${alpha(c['emerald-500'], 0.3)}`,
          }}
        >
          {/* lucide:shield-check */}
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke={c['emerald-400']}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        </div>
        <span style={{ fontSize: 34, letterSpacing: 2 }}>BROKIA</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            fontSize: 76,
            lineHeight: 1.02,
            letterSpacing: -2,
            fontWeight: 300,
          }}
        >
          <span>Sua corretora em ordem,</span>
          <span style={{ color: c['emerald-400'] }}>do cliente ao repasse.</span>
        </div>
        <span style={{ fontSize: 28, color: c['forest-200'], maxWidth: 900 }}>
          Clientes, apólices, renovações, comissões, CRM e IA em um só lugar.
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <span
          style={{
            display: 'flex',
            padding: '10px 22px',
            borderRadius: 999,
            backgroundColor: c['emerald-500'],
            color: c['emerald-950'],
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 2,
          }}
        >
          PLANO FREE
        </span>
        <span style={{ fontSize: 24, color: c['forest-300'] }}>brokia.digital</span>
      </div>
    </div>,
    size,
  );
}
