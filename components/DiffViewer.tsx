"use client";

import React, { useState } from "react";
import type { FileDiffData } from "@/lib/memory/types";

interface DiffViewerProps {
  diffs: FileDiffData[];
  onApprove: (filePath: string) => void;
  onDeny: (filePath: string) => void;
  onApproveAll: () => void;
}

function parseDiffLines(diff: string) {
  const lines = diff.split("\n");
  const result: Array<{ type: "add" | "remove" | "context" | "header"; text: string; oldNum?: number; newNum?: number }> = [];
  let oldLine = 0;
  let newLine = 0;

  for (const line of lines) {
    if (line.startsWith("===") || line.startsWith("---") || line.startsWith("+++") || line.startsWith("Index:")) {
      result.push({ type: "header", text: line });
    } else if (line.startsWith("@@")) {
      const match = line.match(/@@ -(\d+)/);
      if (match) {
        oldLine = parseInt(match[1], 10);
        const match2 = line.match(/\+(\d+)/);
        newLine = match2 ? parseInt(match2[1], 10) : oldLine;
      }
      result.push({ type: "header", text: line });
    } else if (line.startsWith("+")) {
      result.push({ type: "add", text: line.slice(1), newNum: newLine });
      newLine++;
    } else if (line.startsWith("-")) {
      result.push({ type: "remove", text: line.slice(1), oldNum: oldLine });
      oldLine++;
    } else if (line.startsWith(" ")) {
      result.push({ type: "context", text: line.slice(1), oldNum: oldLine, newNum: newLine });
      oldLine++;
      newLine++;
    } else if (line.startsWith("\\")) {
      result.push({ type: "header", text: line });
    }
  }
  return result;
}

function SingleDiff({
  diff,
  onApprove,
  onDeny,
  showApproveAll,
  onApproveAll,
}: {
  diff: FileDiffData;
  onApprove: (fp: string) => void;
  onDeny: (fp: string) => void;
  showApproveAll: boolean;
  onApproveAll: () => void;
}) {
  const [collapsed, setCollapsed] = useState(diff.status !== "pending");
  const lines = parseDiffLines(diff.diff);
  const adds = lines.filter((l) => l.type === "add").length;
  const removes = lines.filter((l) => l.type === "remove").length;
  const fileName = diff.filePath.split("/").pop() ?? diff.filePath;

  const statusLabel =
    diff.status === "approved" ? "Aprovado" :
    diff.status === "denied" ? "Negado" : null;

  return (
    <div className={`diff-viewer diff-viewer--${diff.status}`}>
      <div className="diff-viewer__header" onClick={() => setCollapsed((c) => !c)}>
        <span className="diff-viewer__file-icon">📄</span>
        <span className="diff-viewer__file-name" title={diff.filePath}>{fileName}</span>
        <span className="diff-viewer__file-path">{diff.filePath}</span>
        <span className="diff-viewer__stats">
          {adds > 0 && <span className="diff-viewer__stat-add">+{adds}</span>}
          {removes > 0 && <span className="diff-viewer__stat-remove">-{removes}</span>}
        </span>
        {statusLabel && <span className={`diff-viewer__badge diff-viewer__badge--${diff.status}`}>{statusLabel}</span>}
        <span className="diff-viewer__chevron">{collapsed ? "▸" : "▾"}</span>
      </div>
      {!collapsed && (
        <div className="diff-viewer__body">
          <pre className="diff-viewer__code">
            {lines.map((line, i) => (
              <div key={i} className={`diff-viewer__line diff-viewer__line--${line.type}`}>
                <span className="diff-viewer__line-num diff-viewer__line-num--old">
                  {line.type !== "add" && line.type !== "header" ? line.oldNum : ""}
                </span>
                <span className="diff-viewer__line-num diff-viewer__line-num--new">
                  {line.type !== "remove" && line.type !== "header" ? line.newNum : ""}
                </span>
                <span className="diff-viewer__line-prefix">
                  {line.type === "add" ? "+" : line.type === "remove" ? "-" : line.type === "context" ? " " : ""}
                </span>
                <span className="diff-viewer__line-text">{line.text}</span>
              </div>
            ))}
          </pre>
        </div>
      )}
      {diff.status === "pending" && (
        <div className="diff-viewer__actions">
          <button className="diff-viewer__btn diff-viewer__btn--deny" onClick={() => onDeny(diff.filePath)}>
            ✕ Negar
          </button>
          <button className="diff-viewer__btn diff-viewer__btn--approve" onClick={() => onApprove(diff.filePath)}>
            ✓ Aprovar
          </button>
          {showApproveAll && (
            <button className="diff-viewer__btn diff-viewer__btn--approve-all" onClick={onApproveAll}>
              ✓✓ Aprovar Todas
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function DiffViewer({ diffs, onApprove, onDeny, onApproveAll }: DiffViewerProps) {
  if (diffs.length === 0) return null;

  const hasPending = diffs.some((d) => d.status === "pending");
  const pendingCount = diffs.filter((d) => d.status === "pending").length;

  return (
    <div className="diff-viewer-group">
      <div className="diff-viewer-group__header">
        <span className="diff-viewer-group__icon">📝</span>
        <span className="diff-viewer-group__title">
          {diffs.length} arquivo{diffs.length !== 1 ? "s" : ""} modificado{diffs.length !== 1 ? "s" : ""}
        </span>
        {hasPending && pendingCount > 0 && (
          <span className="diff-viewer-group__pending">{pendingCount} pendente{pendingCount !== 1 ? "s" : ""}</span>
        )}
      </div>
      {diffs.map((d) => (
        <SingleDiff
          key={d.filePath}
          diff={d}
          onApprove={onApprove}
          onDeny={onDeny}
          showApproveAll={pendingCount > 1}
          onApproveAll={onApproveAll}
        />
      ))}
    </div>
  );
}
