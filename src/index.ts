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

    for (const file of listFiles(config.outDir, config.ext)) {
      let text = readFileSync(file, "utf8");
      const edits = [];
      for (const specifier of findSpecifiers(api, file, text)) {
        const modified = rewrite(specifier, file);
        if (modified === undefined) result.unresolved.push({ file, specifier: specifier.text });
        else if (modified !== specifier.text) edits.push({ ...specifier, modified });
      }
      if (!edits.length) continue;

      result.changes.push({ file, changes: edits.map(({ text, modified }) => ({ original: text, modified })) });
      for (const { start, end, modified } of edits.sort((a, b) => b.start - a.start)) {
        text = text.slice(0, start) + modified + text.slice(end);
      }
      if (!options.noEmit) writeFileSync(file, text);
    }
    return result;
  } finally {
    api.close();
  }
}
