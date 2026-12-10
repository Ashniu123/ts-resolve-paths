import { existsSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { type API, JsxEmit } from "typescript/sync";
import type { Config } from "@/config";
import type { Specifier } from "@/specifiers";

/** Runtime extension for each resolved source extension. Anything else is left alone. */
const OUTPUT_EXT: Record<string, string> = {
  ".ts": ".js",
  ".tsx": ".js",
  ".d.ts": ".js",
  ".js": ".js",
  ".jsx": ".jsx",
  ".mts": ".mjs",
  ".d.mts": ".mjs",
  ".mjs": ".mjs",
  ".cts": ".cjs",
  ".d.cts": ".cjs",
  ".cjs": ".cjs",
  ".json": ".json",
};

export type Rewriter = (specifier: Specifier, outFile: string) => string | undefined;

/**
 * Returns a function that maps a specifier in an output file to its relative, extension-full
 * form, the original text when it must stay as is, or `undefined` when it cannot be resolved.
 */
export function createRewriter(api: API, { options, srcDir, outDir }: Config): Rewriter {
  const resolver = api.createModuleResolver(options);
  const isAlias = aliasMatcher(Object.keys(options.paths ?? {}));
  const jsxPreserve = options.jsx === JsxEmit.Preserve;

  return ({ text, mode }, outFile) => {
    if (!isRelative(text) && !isAlias(text)) return text;

    const sourceDir = join(srcDir, relative(outDir, dirname(outFile)));
    const resolved = resolver.resolveModuleName(text, sourceDir, mode).resolvedModule;
    if (!resolved) return undefined;
    if (resolved.isExternalLibraryImport) return text;

    const { extension, resolvedFileName } = resolved;
    const ext = extension === ".tsx" && jsxPreserve ? ".jsx" : OUTPUT_EXT[extension];
    if (!ext) return text;

    const target = emittedPath(resolvedFileName, extension, srcDir, outDir);
    const path = relative(dirname(outFile), target.slice(0, -extension.length) + ext)
      .split(sep)
      .join("/");
    return path.startsWith("../") ? path : `./${path}`;
  };
}

/** Where tsc puts a source file. Declaration files are not emitted, so they stay in place unless copied. */
function emittedPath(file: string, extension: string, srcDir: string, outDir: string): string {
  const rel = relative(srcDir, file);
  if (rel.startsWith("..")) return file;
  const mirrored = join(outDir, rel);
  return extension.startsWith(".d.") && !existsSync(mirrored) ? file : mirrored;
}

function isRelative(specifier: string): boolean {
  return /^\.\.?(\/|$)/.test(specifier);
}

/** Matches tsconfig `paths` keys: exact, or prefix/suffix around a single `*`. */
function aliasMatcher(keys: string[]): (specifier: string) => boolean {
  const patterns = keys.map((key) => {
    const star = key.indexOf("*");
    if (star < 0) return (s: string) => s === key;
    const prefix = key.slice(0, star);
    const suffix = key.slice(star + 1);
    return (s: string) => s.length >= prefix.length + suffix.length && s.startsWith(prefix) && s.endsWith(suffix);
  });
  return (specifier) => patterns.some((match) => match(specifier));
}
