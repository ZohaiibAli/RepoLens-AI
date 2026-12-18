/**
 * Minimal Markdown → PDF renderer (jsPDF, vector text — selectable and searchable).
 * Handles the subset our reports emit: headings, paragraphs, bullet / numbered /
 * checkbox lists, tables, fenced code, blockquotes, rules, and **bold** / `code`.
 * jsPDF is loaded on demand so it stays out of the main bundle.
 */

type Style = "normal" | "bold" | "code";
interface Seg { text: string; style: Style }

// Standard PDF fonts only cover WinAnsi; map common symbols, replace the rest.
function clean(t: string): string {
  return t
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/→/g, "->").replace(/←/g, "<-").replace(/✓|✔/g, "v").replace(/✗|✘/g, "x")
    .replace(/\t/g, "    ")
    // eslint-disable-next-line no-control-regex
    .replace(/[^\u0000-\u00FF\u2013\u2014\u2022\u2026\u20AC\u2122]/gu, "?");
}

function parseInline(text: string): Seg[] {
  const segs: Seg[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) segs.push({ text: text.slice(last, m.index), style: "normal" });
    const tok = m[0];
    segs.push(tok.startsWith("**") ? { text: tok.slice(2, -2), style: "bold" } : { text: tok.slice(1, -1), style: "code" });
    last = m.index! + tok.length;
  }
  if (last < text.length) segs.push({ text: text.slice(last), style: "normal" });
  return segs
    .map(s => ({ ...s, text: clean(s.text.replace(/\*\*|__/g, "").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")) }))
    .filter(s => s.text);
}

export async function markdownToPdf(
  markdown: string,
  opts: { title: string; subtitle?: string; filename: string }
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const maxW = W - M * 2;
  let y = M;

  const ink: [number, number, number] = [30, 41, 59];
  const muted: [number, number, number] = [100, 116, 139];
  const accent: [number, number, number] = [37, 99, 235];

  const setFont = (style: Style, size: number) => {
    doc.setFont(style === "code" ? "courier" : "helvetica", style === "bold" ? "bold" : "normal");
    doc.setFontSize(size);
  };
  const ensure = (h: number) => {
    if (y + h > H - M) { doc.addPage(); y = M; }
  };

  /** Wrap styled segments to a width and draw them; returns nothing, advances y. */
  const drawRich = (segs: Seg[], x: number, width: number, size: number, color = ink, lead = 1.38) => {
    const lh = size * lead;
    type Word = { text: string; style: Style; w: number };
    const words: Word[] = [];
    for (const s of segs) {
      setFont(s.style, size);
      for (const part of s.text.split(/(\s+)/)) {
        if (!part) continue;
        words.push({ text: part, style: s.style, w: doc.getTextWidth(part) });
      }
    }
    let line: Word[] = [];
    let lw = 0;
    const flush = () => {
      ensure(lh);
      let cx = x;
      for (const w of line) {
        setFont(w.style, size);
        doc.setTextColor(...(w.style === "code" ? ([153, 27, 27] as [number, number, number]) : color));
        doc.text(w.text, cx, y + size);
        cx += w.w;
      }
      y += lh;
      line = []; lw = 0;
    };
    for (const w of words) {
      const isSpace = /^\s+$/.test(w.text);
      if (lw + w.w > width && line.length && !isSpace) {
        while (line.length && /^\s+$/.test(line[line.length - 1].text)) line.pop();
        flush();
      }
      if (isSpace && !line.length) continue;
      // break words longer than the line
      if (w.w > width) {
        setFont(w.style, size);
        let chunk = "";
        for (const ch of w.text) {
          if (doc.getTextWidth(chunk + ch) > width - lw) {
            line.push({ text: chunk, style: w.style, w: doc.getTextWidth(chunk) });
            flush(); chunk = ch;
          } else chunk += ch;
        }
        if (chunk) { line.push({ text: chunk, style: w.style, w: doc.getTextWidth(chunk) }); lw += doc.getTextWidth(chunk); }
        continue;
      }
      line.push(w); lw += w.w;
    }
    if (line.length) flush();
  };

  // ── Cover header ──
  doc.setFillColor(...accent);
  doc.rect(0, 0, W, 6, "F");
  setFont("bold", 11);
  doc.setTextColor(...accent);
  doc.text("RepoLens AI", M, y + 12);
  y += 28;
  setFont("bold", 22);
  doc.setTextColor(...ink);
  const titleLines = doc.splitTextToSize(clean(opts.title), maxW) as string[];
  for (const l of titleLines) { doc.text(l, M, y + 22); y += 28; }
  if (opts.subtitle) {
    setFont("normal", 10);
    doc.setTextColor(...muted);
    doc.text(clean(opts.subtitle), M, y + 10);
    y += 18;
  }
  doc.setDrawColor(226, 232, 240);
  doc.line(M, y + 4, W - M, y + 4);
  y += 16;

  // ── Body ──
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const HEAD: Record<number, { size: number; before: number; after: number }> = {
    1: { size: 18, before: 18, after: 8 },
    2: { size: 15, before: 18, after: 6 },
    3: { size: 12.5, before: 12, after: 4 },
    4: { size: 11, before: 10, after: 3 },
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trimEnd();

    // fenced code
    const fence = line.match(/^(`{3,})/);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith(fence[1])) code.push(lines[i++]);
      setFont("code", 8.5);
      const lh = 8.5 * 1.35;
      const pad = 8;
      const wrapped: string[] = [];
      for (const c of code) {
        const parts = doc.splitTextToSize(clean(c) || " ", maxW - pad * 2) as string[];
        wrapped.push(...parts);
      }
      let idx = 0;
      while (idx < wrapped.length) {
        const room = Math.max(1, Math.floor((H - M - y - pad * 2) / lh));
        if (room < 3 && idx < wrapped.length) { doc.addPage(); y = M; continue; }
        const chunk = wrapped.slice(idx, idx + room);
        const bh = chunk.length * lh + pad * 2;
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(M, y, maxW, bh, 4, 4, "F");
        setFont("code", 8.5);
        doc.setTextColor(...ink);
        chunk.forEach((c, k) => doc.text(c, M + pad, y + pad + 8.5 + k * lh));
        y += bh; idx += chunk.length;
        if (idx < wrapped.length) { doc.addPage(); y = M; }
      }
      y += 8;
      continue;
    }

    // table
    if (line.startsWith("|") && /^\|?[\s:-]+\|/.test(lines[i + 1] || "")) {
      const split = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      const head = split(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(split(lines[i++]));
      i--;
      const cols = head.length;
      const colW = maxW / cols;
      const size = 9;
      const padX = 5;
      const drawRow = (cells: string[], header: boolean) => {
        const wrapped = cells.map(c => {
          setFont(header ? "bold" : "normal", size);
          return doc.splitTextToSize(clean(c.replace(/\*\*|`/g, "")), colW - padX * 2) as string[];
        });
        const rh = Math.max(...wrapped.map(w => w.length)) * size * 1.3 + 8;
        ensure(rh);
        if (header) { doc.setFillColor(239, 246, 255); doc.rect(M, y, maxW, rh, "F"); }
        doc.setDrawColor(226, 232, 240);
        doc.line(M, y + rh, M + maxW, y + rh);
        wrapped.forEach((w, c) => {
          setFont(header ? "bold" : "normal", size);
          doc.setTextColor(...ink);
          w.forEach((t, k) => doc.text(t, M + c * colW + padX, y + 4 + size + k * size * 1.3));
        });
        y += rh;
      };
      drawRow(head, true);
      rows.forEach(r => drawRow(Array.from({ length: cols }, (_, c) => r[c] ?? ""), false));
      y += 10;
      continue;
    }

    if (!line.trim()) continue;

    // rule
    if (/^-{3,}$/.test(line.trim())) {
      ensure(14);
      doc.setDrawColor(203, 213, 225);
      doc.line(M, y + 6, W - M, y + 6);
      y += 16;
      continue;
    }

    // heading
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const spec = HEAD[h[1].length];
      ensure(spec.before + spec.size * 2.5);
      y += spec.before;
      drawRich(parseInline(h[2]).map(s => ({ ...s, style: "bold" as Style })), M, maxW, spec.size, h[1].length <= 2 ? accent : ink, 1.25);
      if (h[1].length <= 2) {
        doc.setDrawColor(219, 234, 254);
        doc.line(M, y + 1, W - M, y + 1);
      }
      y += spec.after;
      continue;
    }

    // blockquote
    if (line.startsWith(">")) {
      const text = line.replace(/^>\s?/, "");
      const start = y;
      ensure(20);
      drawRich(parseInline(text), M + 12, maxW - 12, 10, muted);
      doc.setDrawColor(...accent);
      doc.setLineWidth(2);
      doc.line(M + 2, start + 2, M + 2, y - 2);
      doc.setLineWidth(0.5);
      y += 5;
      continue;
    }

    // list item
    const li = line.match(/^(\s*)([-*]|\d+\.)\s+(?:\[( |x)\]\s+)?(.*)$/);
    if (li) {
      const indent = Math.min(2, Math.floor(li[1].length / 2)) * 14;
      const x = M + indent + 14;
      ensure(16);
      const marker = li[3] !== undefined ? (li[3] === "x" ? "[x]" : "[ ]") : /\d/.test(li[2]) ? li[2] : "\u2022";
      setFont("normal", 10);
      doc.setTextColor(...muted);
      doc.text(marker, M + indent + (marker.length > 1 ? 0 : 4), y + 10);
      drawRich(parseInline(li[4]), x + (li[3] !== undefined ? 8 : 0), maxW - indent - 14 - (li[3] !== undefined ? 8 : 0), 10);
      y += 3;
      continue;
    }

    // paragraph (merge consecutive plain lines)
    if (/^\s*([-*]|\d+\.)\s/.test(lines[i - 1] || "")) y += 4;
    let para = line;
    while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,4}\s|>|\||`{3}|[-*]\s|\d+\.\s|-{3,}$)/.test(lines[i + 1])) {
      para += " " + lines[++i].trim();
    }
    drawRich(parseInline(para), M, maxW, 10);
    y += 6;
  }

  // ── Footer on every page ──
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    setFont("normal", 8);
    doc.setTextColor(...muted);
    doc.text("Generated by RepoLens AI", M, H - 24);
    doc.text(`Page ${p} of ${pages}`, W - M, H - 24, { align: "right" });
  }

  doc.save(opts.filename);
}
