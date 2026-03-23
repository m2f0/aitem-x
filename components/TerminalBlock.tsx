"use client";

import { useState, useRef, useEffect, useCallback } from "react";

type BlockState = "pending" | "running" | "completed" | "rejected";

interface TerminalBlockProps {
  command: string;
  lang: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function TerminalBlock({ command, lang }: TerminalBlockProps) {
  const [state, setState] = useState<BlockState>("pending");
  const [output, setOutput] = useState("");
  const [exitCode, setExitCode] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const outputRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  const execute = useCallback(async () => {
    setState("running");
    setOutput("");
    setExitCode(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/terminal/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.text();
        setOutput(err);
        setState("completed");
        setExitCode(1);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (evt.type === "stdout" || evt.type === "stderr") {
              setOutput((prev) => prev + evt.data);
            } else if (evt.type === "exit") {
              setExitCode(evt.code);
              setState("completed");
            } else if (evt.type === "error") {
              setOutput((prev) => prev + `\nError: ${evt.data}`);
              setState("completed");
              setExitCode(1);
            }
          } catch { /* skip malformed */ }
        }
      }

      if (exitCode === null) {
        setState("completed");
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setOutput((prev) => prev + "\n[Process killed]");
        setState("completed");
        setExitCode(-1);
      } else {
        setOutput((prev) => prev + `\nFetch error: ${err}`);
        setState("completed");
        setExitCode(1);
      }
    } finally {
      abortRef.current = null;
    }
  }, [command]); // eslint-disable-line react-hooks/exhaustive-deps

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const reject = useCallback(() => {
    setState("rejected");
  }, []);

  return (
    <div className={`terminal-block terminal-block--${state}`}>
      <div className="terminal-block__header">
        <span className="terminal-block__lang">{lang.toUpperCase()}</span>
        <span className="terminal-block__label">
          {state === "pending" && "Executar comando?"}
          {state === "running" && "Executando..."}
          {state === "completed" && "Concluido"}
          {state === "rejected" && "Rejeitado"}
        </span>
      </div>

      <pre className="terminal-block__command">
        <code dangerouslySetInnerHTML={{ __html: escapeHtml(command) }} />
      </pre>

      <div className="terminal-block__actions">
        {state === "pending" && (
          <>
            <button className="terminal-block__btn terminal-block__btn--authorize" onClick={execute}>
              Autorizar
            </button>
            <button className="terminal-block__btn terminal-block__btn--reject" onClick={reject}>
              Rejeitar
            </button>
          </>
        )}
        {state === "running" && (
          <button className="terminal-block__btn terminal-block__btn--stop" onClick={stop}>
            Parar
          </button>
        )}
        {state === "completed" && exitCode !== null && (
          <span className={`terminal-block__exit ${exitCode === 0 ? "terminal-block__exit--ok" : "terminal-block__exit--fail"}`}>
            exit: {exitCode}
          </span>
        )}
      </div>

      {(state === "running" || state === "completed") && output && (
        <pre className="terminal-block__output" ref={outputRef}>
          <code dangerouslySetInnerHTML={{ __html: escapeHtml(output) }} />
        </pre>
      )}

      {state === "running" && (
        <div className="terminal-block__spinner">▋</div>
      )}
    </div>
  );
}
