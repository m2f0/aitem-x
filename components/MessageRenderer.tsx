"use client";

import React, { useState } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { TerminalBlock } from "./TerminalBlock";
import { ToolCallIndicator } from "./ToolCallIndicator";
import { ThinkingBlock } from "./ThinkingBlock";

const EXEC_LANGS = new Set([
  "bash", "sh", "shell", "zsh",
  "cmd", "powershell", "ps1",
  "terminal", "console",
]);

const TOOL_CALL_LANGS = new Set(["tool-start", "tool-end"]);

interface Segment {
  type: "markdown" | "exec" | "tool-call" | "thinking";
  content: string;
  lang?: string;
}

const FENCE_RE = /^```([\w-]*)\s*$/;

function parseSegments(text: string): Segment[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const segments: Segment[] = [];
  let mdBuffer: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const fenceMatch = lines[i].match(FENCE_RE);

    if (fenceMatch) {
      const lang = fenceMatch[1].toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !FENCE_RE.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;

      if (lang === "thinking" && codeLines.length > 0) {
        if (mdBuffer.length > 0) {
          segments.push({ type: "markdown", content: mdBuffer.join("\n") });
          mdBuffer = [];
        }
        segments.push({ type: "thinking", content: codeLines.join("\n"), lang });
      } else if (TOOL_CALL_LANGS.has(lang) && codeLines.length > 0) {
        if (mdBuffer.length > 0) {
          segments.push({ type: "markdown", content: mdBuffer.join("\n") });
          mdBuffer = [];
        }
        segments.push({ type: "tool-call", content: codeLines.join("\n"), lang });
      } else if (EXEC_LANGS.has(lang) && codeLines.length > 0) {
        if (mdBuffer.length > 0) {
          segments.push({ type: "markdown", content: mdBuffer.join("\n") });
          mdBuffer = [];
        }
        segments.push({ type: "exec", content: codeLines.join("\n"), lang });
      } else {
        mdBuffer.push("```" + fenceMatch[1]);
        mdBuffer.push(...codeLines);
        mdBuffer.push("```");
      }
    } else {
      mdBuffer.push(lines[i]);
      i++;
    }
  }

  if (mdBuffer.length > 0) {
    const joined = mdBuffer.join("\n");
    if (joined.trim()) {
      segments.push({ type: "markdown", content: joined });
    }
  }

  return segments;
}

type RenderGroup =
  | { kind: "markdown"; content: string }
  | { kind: "exec"; content: string; lang: string }
  | { kind: "thinking"; content: string }
  | { kind: "tools"; items: Array<{ phase: "start" | "end"; content: string }> };

function groupSegments(segments: Segment[]): RenderGroup[] {
  const groups: RenderGroup[] = [];
  let toolBuf: RenderGroup & { kind: "tools" } | null = null;

  for (const seg of segments) {
    if (seg.type === "tool-call") {
      if (!toolBuf) {
        toolBuf = { kind: "tools", items: [] };
      }
      toolBuf.items.push({
        phase: seg.lang === "tool-start" ? "start" : "end",
        content: seg.content,
      });
    } else {
      if (toolBuf) {
        groups.push(toolBuf);
        toolBuf = null;
      }
      if (seg.type === "thinking") {
        groups.push({ kind: "thinking", content: seg.content });
      } else if (seg.type === "markdown") {
        groups.push({ kind: "markdown", content: seg.content });
      } else {
        groups.push({ kind: "exec", content: seg.content, lang: seg.lang! });
      }
    }
  }
  if (toolBuf) groups.push(toolBuf);
  return groups;
}

const COLLAPSE_THRESHOLD = 3;

function ToolCallGroup({ items }: { items: Array<{ phase: "start" | "end"; content: string }> }) {
  const [expanded, setExpanded] = useState(false);
  const shouldCollapse = items.length > COLLAPSE_THRESHOLD;
  const visible = shouldCollapse && !expanded ? items.slice(0, 2) : items;
  const hidden = items.length - 2;

  return (
    <div className="tool-call-group">
      {visible.map((item, i) => (
        <ToolCallIndicator key={i} phase={item.phase} content={item.content} />
      ))}
      {shouldCollapse && !expanded && (
        <button
          className="tool-call-group__toggle"
          onClick={() => setExpanded(true)}
        >
          + {hidden} more tools...
        </button>
      )}
    </div>
  );
}

interface MessageRendererProps {
  text: string;
}

export function MessageRenderer({ text }: MessageRendererProps) {
  const segments = parseSegments(text);

  if (segments.length === 1 && segments[0].type === "markdown") {
    return <MarkdownRenderer text={text} />;
  }

  const groups = groupSegments(segments);

  return (
    <>
      {groups.map((group, i) => {
        if (group.kind === "thinking") {
          return <ThinkingBlock key={i} content={group.content} />;
        }
        if (group.kind === "markdown") {
          return <MarkdownRenderer key={i} text={group.content} />;
        }
        if (group.kind === "tools") {
          return <ToolCallGroup key={i} items={group.items} />;
        }
        return <TerminalBlock key={i} command={group.content} lang={group.lang} />;
      })}
    </>
  );
}
