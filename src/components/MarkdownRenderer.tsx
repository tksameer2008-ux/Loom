import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy, WrapText } from 'lucide-react';
import type { Components } from 'react-markdown';

interface CodeBlockProps {
  className?: string;
  children?: React.ReactNode;
}

function extractText(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractText(props.children);
  }
  return '';
}

function CodeBlock({ className, children }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);

  const language = useMemo(() => {
    const match = /language-([\w+-]+)/.exec(className || '');
    return match ? match[1] : 'text';
  }, [className]);

  const rawCode = useMemo(() => extractText(children).replace(/\n$/, ''), [children]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-[#E6E6E2] dark:border-[#2C2C32] bg-[#F8F8F7] dark:bg-[#1B1B1F]">
      <div className="flex items-center justify-between gap-3 border-b border-[#E6E6E2] dark:border-[#2C2C32] px-3.5 py-2 text-xs text-[#63636B] dark:text-[#A1A1AA]">
        <span className="font-mono lowercase truncate">{language}</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWrap((v) => !v)}
            title={wrap ? 'Disable line wrap' : 'Wrap long lines'}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              wrap
                ? 'bg-[#E6E6E2] dark:bg-[#2F2F36] text-[#18181B] dark:text-[#F2F2F4]'
                : 'hover:bg-[#ECECE8] dark:hover:bg-[#27272C] hover:text-[#18181B] dark:hover:text-[#F2F2F4]'
            }`}
          >
            <WrapText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Wrap</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs hover:bg-[#ECECE8] dark:hover:bg-[#27272C] hover:text-[#18181B] dark:hover:text-[#F2F2F4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span className="text-[#0F766E] dark:text-[#2DD4BF]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto loom-scroll">
        <pre
          className={`m-0 px-4 py-3.5 text-[13px] leading-[1.6] font-mono ${
            wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
          }`}
        >
          <code className={className}>{children}</code>
        </pre>
      </div>
    </div>
  );
}

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
}

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
  isStreaming,
}: MarkdownRendererProps) {
  const components: Components = useMemo(
    () => ({
      h1: ({ children }) => (
        <h1 className="mt-6 mb-2.5 text-[1.4rem] font-semibold tracking-tight text-[#18181B] dark:text-[#F2F2F4] leading-snug first:mt-0">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="mt-5 mb-2 text-[1.18rem] font-semibold tracking-tight text-[#18181B] dark:text-[#F2F2F4] leading-snug first:mt-0">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="mt-4 mb-1.5 text-[1.03rem] font-semibold text-[#18181B] dark:text-[#F2F2F4] leading-snug first:mt-0">
          {children}
        </h3>
      ),
      p: ({ children }) => (
        <p className="my-3 leading-[1.7] text-[15.5px] text-[#222226] dark:text-[#E5E5E8] first:mt-0 last:mb-0">
          {children}
        </p>
      ),
      ul: ({ children }) => (
        <ul className="my-3 list-disc pl-6 space-y-1.5 text-[15.5px] leading-[1.65] text-[#222226] dark:text-[#E5E5E8]">
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="my-3 list-decimal pl-6 space-y-1.5 text-[15.5px] leading-[1.65] text-[#222226] dark:text-[#E5E5E8]">
          {children}
        </ol>
      ),
      li: ({ children }) => <li className="pl-0.5 marker:text-[#8A8A93]">{children}</li>,
      strong: ({ children }) => (
        <strong className="font-semibold text-[#18181B] dark:text-[#FFFFFF]">{children}</strong>
      ),
      blockquote: ({ children }) => (
        <blockquote className="my-4 rounded-xl border border-[#E6E6E2] dark:border-[#2C2C32] bg-[#F8F8F7] dark:bg-[#1B1B1F] px-4 py-3 text-[#48484F] dark:text-[#C8C8D0]">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-6 border-[#E8E8E4] dark:border-[#2A2A30]" />,
      a: ({ href, children }) => (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#0F766E] dark:text-[#2DD4BF] underline underline-offset-[3px] decoration-[#0F766E]/40 dark:decoration-[#2DD4BF]/40 hover:decoration-[#0F766E] dark:hover:decoration-[#2DD4BF] transition-colors"
        >
          {children}
        </a>
      ),
      table: ({ children }) => (
        <div className="my-4 overflow-x-auto rounded-xl border border-[#E6E6E2] dark:border-[#2C2C32] loom-scroll">
          <table className="w-full border-collapse text-left text-sm tabular-nums">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-[#F6F6F4] dark:bg-[#1D1D22] border-b border-[#E6E6E2] dark:border-[#2C2C32] text-[#18181B] dark:text-[#F2F2F4]">
          {children}
        </thead>
      ),
      th: ({ children }) => (
        <th className="px-3.5 py-2.5 font-semibold text-xs whitespace-nowrap">{children}</th>
      ),
      td: ({ children }) => (
        <td className="px-3.5 py-2.5 border-t border-[#ECECE8] dark:border-[#26262C] text-[#2B2B31] dark:text-[#DCDCDE] align-top">
          {children}
        </td>
      ),
      pre: ({ children }) => {
        if (React.isValidElement(children)) {
          const childProps = children.props as { className?: string; children?: React.ReactNode };
          return (
            <CodeBlock className={childProps.className}>
              {childProps.children}
            </CodeBlock>
          );
        }
        return <CodeBlock>{children}</CodeBlock>;
      },
      code: ({ className, children }) => {
        const isBlock = Boolean(className && className.includes('language-'));
        if (isBlock) {
          return <code className={className}>{children}</code>;
        }
        return (
          <code className="rounded-md bg-[#F0F0ED] dark:bg-[#242429] px-1.5 py-0.5 font-mono text-[0.86em] text-[#18181B] dark:text-[#F2F2F4]">
            {children}
          </code>
        );
      },
    }),
    []
  );

  return (
    <div className="min-w-0 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { ignoreMissing: true }]]}
        components={components}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && <span className="loom-cursor" aria-hidden="true" />}
    </div>
  );
});
