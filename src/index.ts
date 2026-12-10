import { readFileSync, writeFileSync } from "node:fs";
import { API } from "typescript/sync";
import { type ConfigOptions, loadConfig } from "@/config";
import { listFiles } from "@/files";
import { createRewriter } from "@/resolve";
import { findSpecifiers } from "@/specifiers";

export { ConfigError, DEFAULT_EXT } from "@/config";

export interface ResolveTsPathsOptions extends ConfigOptions {
  /** Compute changes without writing files. */
  noEmit?: boolean;
}

export interface FileChange {
  file: string;
  changes: { original: string; modified: string }[];
}

export interface Unresolved {
  file: string;
  specifier: string;
}

export interface ResolveTsPathsResult {
  changes: FileChange[];
  unresolved: Unresolved[];
}

/** Rewrite path aliases (and extensionless relative imports) in tsc output to relative paths. */
export async function resolveTsPaths(options: ResolveTsPathsOptions = {}): Promise<ResolveTsPathsResult> {
  const api = new API({ cwd: process.cwd() });
  try {
    const config = loadConfig(api, options);
    const rewrite = createRewriter(api, config);
    const result: ResolveTsPathsResult = { changes: [], unresolved: [] };

    for (const [file, root] of ownedFiles(config.outDirs, config.ext)) {
      let text = readFileSync(file, "utf8");
      const edits = [];
      for (const specifier of findSpecifiers(api, file, text)) {
        const modified = rewrite(specifier, file, root);
        if (modified === undefined) result.unresolved.push({ file, specifier: specifier.text });
        else if (modified !== specifier.text) edits.push({ ...specifier, modified });
      }
      if (!edits.length) continue;

      result.changes.push({ file, changes: edits.map(({ text, modified }) => ({ original: text, modified })) });
      for (const { start, end, modified } of edits.sort((a, b) => b.start - a.start)) {
        text = text.slice(0, start) + escape(modified, text[start - 1]) + text.slice(end);
      }
      if (!options.noEmit) writeFileSync(file, text);
    }
    return result;
  } finally {
    api.close();
  }
}

/** Each output file paired with the most specific root containing it (declarationDir may sit inside outDir). */
function ownedFiles(roots: string[], ext: string[]): Map<string, string> {
  const owner = new Map<string, string>();
  for (const root of [...roots].sort((a, b) => a.length - b.length)) {
    for (const file of listFiles(root, ext)) owner.set(file, root);
  }
  return owner;
}

/** Escapes a specifier for the string literal it replaces. */
function escape(specifier: string, quote: string): string {
  const escaped = specifier.replaceAll("\\", "\\\\").replaceAll(quote, `\\${quote}`);
  return quote === "`" ? escaped.replaceAll("${", "\\${") : escaped;
}
