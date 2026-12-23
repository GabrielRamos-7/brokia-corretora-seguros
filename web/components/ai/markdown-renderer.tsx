// Markdown gerado pela IA (PRD, seção 11.4): react-markdown + remark-gfm (tabelas) +
// rehype-sanitize. HTML bruto é descartado (`skipHtml`), links só http(s), abertos em nova aba
// com rel="noopener noreferrer". NUNCA usar dangerouslySetInnerHTML.
import type { ComponentProps } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/cn';

/** Schema padrão do sanitize, com links e imagens restritos a http(s). */
const schema = {
  ...defaultSchema,
  protocols: { ...defaultSchema.protocols, href: ['http', 'https'], src: ['http', 'https'] },
};

const SAFE_URL = /^(https?:)?\/\//i;

/** URL externa segura, âncora ou caminho relativo; o resto vira `undefined` (texto sem link). */
function safeUrl(url: string): string | undefined {
  const value = url.trim();
  if (SAFE_URL.test(value) || value.startsWith('/') || value.startsWith('#')) return value;
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? undefined : value;
}

/** Props do elemento sem o nó da AST que o react-markdown repassa (não vai para o DOM). */
function clean<P extends { node?: unknown }>(props: P): Omit<P, 'node'> {
  const copy = { ...props };
  delete copy.node;
  return copy;
}

const components: Components = {
  h1: (props) => (
    <h3
      className="mt-5 mb-2 font-display text-lg font-normal tracking-tight text-forest-950"
      {...clean(props)}
    />
  ),
  h2: (props) => (
    <h3
      className="mt-5 mb-2 font-display text-lg font-normal tracking-tight text-forest-950"
      {...clean(props)}
    />
  ),
  h3: (props) => (
    <h4 className="mt-4 mb-1.5 text-sm font-semibold text-forest-950" {...clean(props)} />
  ),
  h4: (props) => (
    <h5 className="mt-4 mb-1.5 text-sm font-semibold text-forest-950" {...clean(props)} />
  ),
  p: (props) => <p className="my-2.5 leading-relaxed" {...clean(props)} />,
  strong: (props) => <strong className="font-semibold text-forest-950" {...clean(props)} />,
  ul: (props) => (
    <ul
      className="my-2.5 flex list-disc flex-col gap-1.5 pl-5 marker:text-emerald-500"
      {...clean(props)}
    />
  ),
  ol: (props) => (
    <ol
      className="my-2.5 flex list-decimal flex-col gap-1.5 pl-5 marker:font-mono marker:text-xs marker:text-forest-500"
      {...clean(props)}
    />
  ),
  li: (props) => <li className="pl-1 leading-relaxed" {...clean(props)} />,
  a: (raw) => {
    const { href, ...props } = clean(raw);
    const url = href ? safeUrl(href) : undefined;
    if (!url) return <span {...props} />;
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-emerald-700 underline decoration-emerald-500/40 underline-offset-2 hover:text-emerald-800"
        {...props}
      />
    );
  },
  blockquote: (props) => (
    <blockquote
      className="my-3 border-l-2 border-emerald-500/40 pl-4 text-forest-700 italic"
      {...clean(props)}
    />
  ),
  code: (raw) => {
    const { className, ...props } = clean(raw);
    return (
      <code
        className={cn(
          'rounded-md bg-forest-50 px-1.5 py-0.5 font-mono text-[0.85em] text-forest-900',
          className,
        )}
        {...props}
      />
    );
  },
  pre: (props) => (
    <pre
      className="my-3 overflow-x-auto rounded-tile border border-forest-900/5 bg-forest-50 p-4 text-xs [&_code]:bg-transparent [&_code]:p-0"
      {...clean(props)}
    />
  ),
  hr: () => <hr className="my-4 border-forest-900/10" />,
  table: (props) => (
    <div className="my-3 overflow-x-auto rounded-tile border border-forest-900/5">
      <table className="w-full border-collapse text-left text-xs" {...clean(props)} />
    </div>
  ),
  thead: (props) => <thead className="bg-forest-50/80" {...clean(props)} />,
  th: (props) => (
    <th
      className="border-b border-forest-900/5 px-3 py-2 text-[10px] font-semibold tracking-widest whitespace-nowrap text-forest-600 uppercase"
      {...clean(props)}
    />
  ),
  td: (props) => (
    <td
      className="border-b border-forest-900/5 px-3 py-2 align-top text-forest-800 [tr:last-child_&]:border-b-0"
      {...clean(props)}
    />
  ),
  img: () => null,
};

export interface MarkdownRendererProps extends Pick<ComponentProps<'div'>, 'className'> {
  content: string;
}

export function MarkdownRenderer({ content, className }: MarkdownRendererProps) {
  return (
    <div
      className={cn(
        'text-sm text-forest-800 [&>:first-child]:mt-0 [&>:last-child]:mb-0 wrap-break-word',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, schema]]}
        components={components}
        skipHtml
        urlTransform={(url) => safeUrl(url) ?? ''}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
