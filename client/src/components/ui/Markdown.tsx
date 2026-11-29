import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import CodeBlock from "./CodeBlock";

const components: Components = {
  // react-markdown renders fenced blocks as <pre><code>; hand them to CodeBlock
  // whole, and leave inline `code` as a small chip.
  pre: ({ children }) => <>{children}</>,
  code({ className, children }) {
    const text = String(children ?? "");
    const language = /language-([\w+-]+)/.exec(className || "")?.[1];
    if (!language && !text.includes("\n")) {
      return (
        <code className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono text-[0.85em] text-cyan-200">
          {children}
        </code>
      );
    }
    return <CodeBlock code={text} language={language} className="my-3" maxHeight="24rem" />;
  },
  p: ({ children }) => <p className="my-2.5 leading-relaxed">{children}</p>,
  h1: ({ children }) => <h3 className="mb-2 mt-5 text-lg font-bold text-white">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-2 mt-5 text-base font-bold text-white">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-1.5 mt-4 text-sm font-bold text-white">{children}</h4>,
  h4: ({ children }) => <h4 className="mb-1.5 mt-3 text-sm font-semibold text-slate-100">{children}</h4>,
  ul: ({ children }) => <ul className="my-2.5 list-disc space-y-1 pl-5 marker:text-slate-500">{children}</ul>,
  ol: ({ children }) => <ol className="my-2.5 list-decimal space-y-1 pl-5 marker:text-slate-500">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-400 underline decoration-blue-400/40 hover:text-blue-300">
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-blue-500/50 pl-4 text-slate-400">{children}</blockquote>
  ),
  hr: () => <hr className="my-4 border-white/[0.08]" />,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-white/[0.08]">
      <table className="w-full text-left text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-white/[0.04] text-slate-300">{children}</thead>,
  th: ({ children }) => <th className="px-3 py-2 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-t border-white/[0.06] px-3 py-2 text-slate-400">{children}</td>,
};

/** Renders model or repository Markdown in the app's dark style. Raw HTML is never rendered. */
const Markdown: React.FC<{ children: string; className?: string }> = ({ children, className = "" }) => (
  <div className={`text-sm text-slate-300 ${className}`}>
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {children}
    </ReactMarkdown>
  </div>
);

export default Markdown;
