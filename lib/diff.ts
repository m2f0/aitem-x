import { createTwoFilesPatch } from "diff";

const MAX_DIFF_LINES = 500;

export function computeUnifiedDiff(
  filePath: string,
  oldContent: string,
  newContent: string,
): string | null {
  if (oldContent === newContent) return null;

  const patch = createTwoFilesPatch(
    `a/${filePath}`,
    `b/${filePath}`,
    oldContent,
    newContent,
    "",
    "",
    { context: 3 },
  );

  const lines = patch.split("\n");
  if (lines.length > MAX_DIFF_LINES) {
    const truncated = lines.slice(0, MAX_DIFF_LINES);
    truncated.push(`\n... ${lines.length - MAX_DIFF_LINES} linhas omitidas ...`);
    return truncated.join("\n");
  }

  return patch;
}
