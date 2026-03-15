"use client";

import React from "react";

interface MarkdownRendererProps {
  text: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const ESC_STAR = "\u0000STAR\u0000";
const ESC_BACK = "\u0000BACK\u0000";
const ESC_TICK = "\u0000TICK\u0000";

function inlineMarkdown(line: string): string {
  let out = line;
  out = out.replace(/\\\*/g, ESC_STAR);
  out = out.replace(/\\\\/g, ESC_BACK);
  out = out.replace(/\\`/g, ESC_TICK);

  out = escapeHtml(out);

  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*(.+?)\*/g, "<em>$1</em>");
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");

  out = out.replaceAll(ESC_STAR, "*");
  out = out.replaceAll(ESC_BACK, "\\");
  out = out.replaceAll(ESC_TICK, "`");

  return out;
}

function toHtml(src: string): string {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const parts: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i++;
      continue;
    }

    if (/^#{1,4}\s/.test(line)) {
      const level = line.match(/^(#+)/)![1].length;
      const text = line.replace(/^#+\s*/, "");
      parts.push(`<h${level}>${inlineMarkdown(text)}</h${level}>`);
      i++;
      continue;
    }

    if (/^```/.test(line)) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) {
        codeLines.push(escapeHtml(lines[i]));
        i++;
      }
      i++;
      parts.push(`<pre><code>${codeLines.join("\n")}</code></pre>`);
      continue;
    }

    if (/^>\s/.test(line)) {
      const bqLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        bqLines.push(inlineMarkdown(lines[i].replace(/^>\s?/, "")));
        i++;
      }
      parts.push(`<blockquote>${bqLines.join("<br/>")}</blockquote>`);
      continue;
    }

    if (/^---$/.test(line.trim()) || /^\*\*\*$/.test(line.trim())) {
      parts.push("<hr/>");
      i++;
      continue;
    }

    const olMatch = line.match(/^(\d+)\.\s(.+)/);
    if (olMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\d+)\.\s(.+)/);
        if (!m) break;
        items.push(`<li>${inlineMarkdown(m[2])}</li>`);
        i++;
      }
      parts.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s(.+)/);
    if (ulMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^[-*]\s(.+)/);
        if (!m) break;
        items.push(`<li>${inlineMarkdown(m[1])}</li>`);
        i++;
      }
      parts.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    parts.push(`<p>${inlineMarkdown(line)}</p>`);
    i++;
  }

  return parts.join("");
}

export function MarkdownRenderer({ text }: MarkdownRendererProps) {
  const html = toHtml(text);
  return <div className="speech-overlay__markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
