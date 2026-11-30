import { useMemo } from 'react';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('json', json);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('css', css);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('markdown', markdown);

const HINT_TO_LANG: Record<string, string> = {
  JavaScript: 'javascript',
  TypeScript: 'typescript',
  Python: 'python',
  JSON: 'json',
  SQL: 'sql',
  Shell: 'bash',
  CSS: 'css',
  HTML: 'xml',
};

interface CodeBlockProps {
  code: string;
  languageHint?: string;
  blurred?: boolean;
  onReveal?: () => void;
}

export default function CodeBlock({
  code,
  languageHint,
  blurred = false,
  onReveal,
}: CodeBlockProps) {
  const highlightedHtml = useMemo(() => {
    const sample = code.slice(0, 12000);
    try {
      const lang = languageHint ? HINT_TO_LANG[languageHint] : undefined;
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(sample, { language: lang, ignoreIllegals: true }).value;
      }
      return hljs.highlightAuto(sample, [
        'typescript',
        'javascript',
        'python',
        'json',
        'sql',
        'bash',
        'css',
        'xml',
        'yaml',
      ]).value;
    } catch {
      return null;
    }
  }, [code, languageHint]);

  if (!highlightedHtml || blurred) {
    return (
      <pre
        dir="auto"
        onClick={() => blurred && onReveal?.()}
        className={`whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-[#111827] dark:text-[#ECECEF] ${
          blurred ? 'cursor-pointer select-none blur-[6px]' : ''
        }`}
      >
        {code}
      </pre>
    );
  }

  return (
    <pre
      dir="ltr"
      className="velt-hljs whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-[#111827] dark:text-[#ECECEF]"
    >
      <code dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
      {code.length > 12000 ? (
        <span className="mt-2 block text-[11px] text-[#8E8E93]">
          … {code.slice(12000)}
        </span>
      ) : null}
    </pre>
  );
}
