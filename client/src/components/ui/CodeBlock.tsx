import { useState } from "react";
import { Highlight, themes } from "prism-react-renderer";
import { Check, Copy } from "lucide-react";

// Names models and file extensions use, mapped to the grammars the highlighter ships.
const ALIASES: Record<string, string> = {
  js: "javascript", mjs: "javascript", cjs: "javascript", node: "javascript",
  ts: "typescript", py: "python", sh: "bash", shell: "bash", zsh: "bash",
  yml: "yaml", html: "markup", xml: "markup", vue: "markup", ejs: "markup",
  golang: "go", rs: "rust", kt: "kotlin", cs: "csharp", docker: "docker",
};

const normalizeLanguage = (lang?: string) => {
  const key = (lang || "text").toLowerCase();
  return ALIASES[key] || key;
};

interface CodeBlockProps {
  code: string;
  language?: string;
  /** Shown above the code, e.g. a file path. */
  title?: string;
  /** Line number to start counting from; omit to hide the gutter. */
  startLine?: number;
  /** Lines (1-based, relative to the block) to tint. */
  highlight?: number[];
  maxHeight?: string;
  className?: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({
  code,
  language,
  title,
  startLine,
  highlight = [],
  maxHeight = "28rem",
  className = "",
}) => {
  const [copied, setCopied] = useState(false);
  const lang = normalizeLanguage(language);
  const text = code.replace(/\n$/, "");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be denied (insecure context); nothing useful to do.
    }
  };

  return (
    <div className={`overflow-hidden rounded-xl border border-white/[0.08] bg-[#0a1020] ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-white/[0.03] px-3.5 py-2">
        <span className="min-w-0 truncate font-mono text-[11px] text-slate-400">
          {title || (lang === "text" ? "code" : lang)}
        </span>
        <button
          onClick={copy}
          aria-label="Copy code"
          className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <Highlight theme={themes.vsDark} code={text} language={lang}>
        {({ tokens, getLineProps, getTokenProps }) => (
          <pre
            className="m-0 overflow-auto p-0 text-[12.5px] leading-[1.65]"
            style={{ maxHeight, background: "transparent", fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" }}
          >
            <code className="block min-w-max py-3">
              {tokens.map((line, i) => {
                const { key: _lineKey, ...lineProps } = getLineProps({ line });
                const marked = highlight.includes(i + 1);
                return (
                  <div
                    key={i}
                    {...lineProps}
                    className={`flex px-3.5 ${marked ? "bg-rose-500/15" : ""}`}
                  >
                    {startLine !== undefined && (
                      <span className="mr-4 w-8 shrink-0 select-none text-right text-slate-600">{startLine + i}</span>
                    )}
                    <span className="whitespace-pre">
                      {line.map((token, k) => {
                        const { key: _tokenKey, ...tokenProps } = getTokenProps({ token });
                        return <span key={k} {...tokenProps} />;
                      })}
                      {line.length === 0 || (line.length === 1 && line[0].empty) ? " " : null}
                    </span>
                  </div>
                );
              })}
            </code>
          </pre>
        )}
      </Highlight>
    </div>
  );
};

export default CodeBlock;
