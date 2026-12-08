import hljs from 'highlight.js';
import { Check, Code2, Copy } from 'lucide-react';
import { isValidElement, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function sanitizeUrl(href) {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (/^(https?:|mailto:|\/|#)/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");
}

function renderHighlightedHtmlToNodes(html) {
  const nodes = [];
  const stack = [];
  const tagRegex = /<span class="([^"]+)">|<\/span>/g;
  let lastIndex = 0;
  let keyCounter = 0;
  let match;

  const pushText = (rawText) => {
    if (!rawText) return;
    const text = decodeHtmlEntities(rawText);
    const activeClass = stack[stack.length - 1];
    if (activeClass) {
      nodes.push(
        <span key={`t-${keyCounter++}`} className={activeClass}>
          {text}
        </span>,
      );
    } else {
      nodes.push(text);
    }
  };

  while ((match = tagRegex.exec(html)) !== null) {
    if (match.index > lastIndex) {
      pushText(html.slice(lastIndex, match.index));
    }
    if (match[1]) {
      stack.push(match[1]);
    } else if (stack.length > 0) {
      stack.pop();
    }
    lastIndex = tagRegex.lastIndex;
  }

  if (lastIndex < html.length) {
    pushText(html.slice(lastIndex));
  }

  return nodes;
}

function normalizeMathDelimiters(raw) {
  if (typeof raw !== 'string') return '';
  let text = raw.replace(/\\\[([\s\S]*?)\\\]/g, (_m, expr) => {
    const clean = expr.trim();
    return clean ? `\n\`\`\`math\n${clean}\n\`\`\`\n` : '';
  });
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_m, expr) => {
    const clean = expr.trim();
    return clean ? `\n\`\`\`math\n${clean}\n\`\`\`\n` : '';
  });
  text = text.replace(/\\\((.+?)\\\)/g, (_m, expr) => {
    const clean = expr.trim();
    return clean ? `\`${clean}\`` : '';
  });
  return text;
}

function extractCodeText(node) {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractCodeText).join('');
  if (isValidElement(node)) return extractCodeText(node.props?.children);
  return '';
}

export function CodeBlock({ language, code, onInspectCode }) {
  const [copied, setCopied] = useState(false);

  const highlightedNodes = useMemo(() => {
    if (language === 'math') return null;
    try {
      const result =
        language && hljs.getLanguage(language)
          ? hljs.highlight(code, { language })
          : hljs.highlightAuto(code);
      return renderHighlightedHtmlToNodes(result.value);
    } catch {
      return null;
    }
  }, [code, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (language === 'math') {
    return (
      <div className="my-3 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100/80 px-4 py-3 text-center font-mono text-sm text-slate-900 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-100">
        {code}
      </div>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200 bg-[#0A0D14] text-slate-100 dark:border-white/[0.09]">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#111520] px-3.5 py-2 text-xs text-slate-400">
        <span className="font-mono text-[11px] uppercase tracking-wide text-slate-300">
          {language || 'code'}
        </span>
        <div className="flex items-center gap-1.5">
          {onInspectCode && (
            <button
              type="button"
              onClick={() => onInspectCode({ language: language || 'text', code })}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-blue-400 transition-colors hover:bg-blue-500/15 hover:text-blue-300"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Workbench</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed">
        <code className="font-mono">{highlightedNodes ?? code}</code>
      </pre>
    </div>
  );
}

export function extractFencedArtifacts(markdown) {
  if (typeof markdown !== 'string' || !markdown) return [];
  const artifacts = [];
  const regex = /```([\w+-]*)\n([\s\S]*?)```/g;
  let match;
  let index = 1;
  while ((match = regex.exec(markdown)) !== null) {
    const language = (match[1] || 'text').toLowerCase();
    const code = match[2].replace(/\n$/, '');
    if (!code.trim() || language === 'math') continue;
    const extMap = {
      javascript: 'js',
      js: 'js',
      jsx: 'jsx',
      html: 'html',
      css: 'css',
      json: 'json',
      python: 'py',
      py: 'py',
      sql: 'sql',
      bash: 'sh',
      sh: 'sh',
      markdown: 'md',
      md: 'md',
      yaml: 'yml',
    };
    const ext = extMap[language] || language || 'txt';
    artifacts.push({
      id: `artifact-${index}`,
      name: `snippet-${index}.${ext}`,
      language,
      code,
    });
    index += 1;
  }
  return artifacts;
}

export function MarkdownRenderer({ content, onInspectCode }) {
  const normalizedContent = useMemo(
    () => normalizeMathDelimiters(typeof content === 'string' ? content : String(content ?? '')),
    [content],
  );

  if (!normalizedContent.trim()) {
    return null;
  }

  return (
    <div className="prose-armx min-w-0 break-words text-[14.5px] leading-relaxed text-slate-800 dark:text-slate-200">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-5 mb-2.5 font-display text-xl font-semibold tracking-tight text-slate-900 first:mt-0 dark:text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 mb-2 font-display text-lg font-semibold tracking-tight text-slate-900 first:mt-0 dark:text-white">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3.5 mb-1.5 font-display text-base font-semibold text-slate-900 first:mt-0 dark:text-white">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-3 mb-1 font-display text-sm font-semibold text-slate-900 first:mt-0 dark:text-white">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-950 dark:text-white">{children}</strong>
          ),
          em: ({ children }) => <em className="italic">{children}</em>,
          del: ({ children }) => <del className="line-through opacity-75">{children}</del>,
          hr: () => <hr className="my-4 border-slate-200 dark:border-white/[0.08]" />,
          ul: ({ children }) => (
            <ul className="mb-3 list-disc space-y-1.5 pl-5 last:mb-0">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 list-decimal space-y-1.5 pl-5 last:mb-0">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          input: ({ type, checked }) => {
            if (type === 'checkbox') {
              return (
                <input
                  type="checkbox"
                  checked={Boolean(checked)}
                  readOnly
                  className="mr-2 h-3.5 w-3.5 rounded border-slate-300 align-middle accent-blue-600"
                />
              );
            }
            return null;
          },
          blockquote: ({ children }) => (
            <blockquote className="my-3 rounded-lg border border-slate-200 bg-slate-100/70 px-4 py-2.5 text-slate-700 dark:border-white/[0.09] dark:bg-[#0D1017] dark:text-slate-300">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => {
            const safe = sanitizeUrl(href);
            if (!safe) return <span>{children}</span>;
            return (
              <a
                href={safe}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-600 underline decoration-blue-600/40 underline-offset-2 hover:text-blue-500 dark:text-blue-400"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-white/[0.09]">
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-[#0D1017] dark:text-slate-300">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {children}
            </tbody>
          ),
          tr: ({ children }) => <tr>{children}</tr>,
          th: ({ children }) => (
            <th className="border-b border-slate-200 px-3 py-2 text-left font-semibold dark:border-white/[0.08]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 align-top tabular-nums">{children}</td>
          ),
          pre: ({ children }) => {
            const child = Array.isArray(children) ? children[0] : children;
            if (isValidElement(child)) {
              const className = child.props?.className || '';
              const match = /language-([\w+-]+)/.exec(className);
              const codeText = extractCodeText(child.props?.children).replace(/\n$/, '');
              return (
                <CodeBlock
                  language={match?.[1] || ''}
                  code={codeText}
                  onInspectCode={onInspectCode}
                />
              );
            }
            const fallbackText = extractCodeText(children).replace(/\n$/, '');
            return <CodeBlock language="" code={fallbackText} onInspectCode={onInspectCode} />;
          },
          code: ({ className, children }) => {
            const match = /language-([\w+-]+)/.exec(className || '');
            const text = extractCodeText(children);
            if (match) {
              return (
                <CodeBlock
                  language={match[1]}
                  code={text.replace(/\n$/, '')}
                  onInspectCode={onInspectCode}
                />
              );
            }
            return (
              <code className="rounded bg-slate-200/75 px-1.5 py-0.5 font-mono text-[13px] text-slate-900 dark:bg-white/[0.08] dark:text-slate-100">
                {children}
              </code>
            );
          },
        }}
      >
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}
