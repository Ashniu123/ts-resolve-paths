import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { type API, JsxEmit, ModuleKind, ModuleResolutionKind, type ResolutionMode } from "typescript/sync";
import type { Config } from "@/config";
import type { Specifier } from "@/specifiers";

/** Runtime extension for each resolved source extension. Anything else is left alone. */
const OUTPUT_EXT: Record<string, string> = {
  ".ts": ".js",
  ".tsx": ".js",
  ".d.ts": ".js",
  ".js": ".js",
  ".jsx": ".js",
  ".mts": ".mjs",
  ".d.mts": ".mjs",
  ".mjs": ".mjs",
  ".cts": ".cjs",
  ".d.cts": ".cjs",
  ".cjs": ".cjs",
  ".json": ".json",
};

/** Maps a specifier in a file under output root `root` (outDir or declarationDir). */
export type Rewriter = (specifier: Specifier, outFile: string, root: string) => string | undefined;

/**
 * Returns a function that maps a specifier in an output file to its relative, extension-full
 * form, the original text when it must stay as is, or `undefined` when it cannot be resolved.
 */
export function createRewriter(api: API, { options, srcDir }: Config): Rewriter {
  const resolver = api.createModuleResolver(options);
  const isAlias = aliasMatcher(Object.keys(options.paths ?? {}));
  const jsxPreserve = options.jsx === JsxEmit.Preserve;
  const modeOf = modeResolver(options.moduleResolution);

  return (specifier, outFile, root) => {
    const { text } = specifier;
    if (!isRelative(text) && !isAlias(text)) return text;

    const sourceDir = join(srcDir, relative(root, dirname(outFile)));
    const mode = modeOf(specifier, outFile, sourceDir);
    const resolved = resolver.resolveModuleName(text, sourceDir, mode).resolvedModule;
    if (!resolved) return undefined;
    if (resolved.isExternalLibraryImport) return text;

    const { extension, resolvedFileName } = resolved;
    const ext = jsxPreserve && (extension === ".tsx" || extension === ".jsx") ? ".jsx" : OUTPUT_EXT[extension];
    if (!ext) return text;

    const target = emittedBase(resolvedFileName.slice(0, -extension.length), srcDir, root) + ext;
    const path = relative(dirname(outFile), target).split(sep).join("/");
    return path.startsWith("../") ? path : `./${path}`;
  };
}

/**
 * Extensionless path of a source file's counterpart under `root`. Files outside `srcDir` stay where
 * they are. Declaration files are not emitted; they map to the mirrored path anyway so output never
 * points back into the source tree (copy them alongside if they're needed at type-check time).
 */
function emittedBase(base: string, srcDir: string, root: string): string {
  const rel = relative(srcDir, base);
  return rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel) ? base : join(root, rel);
}

/** Resolution mode as tsc saw it: by syntax, then file extension, then package.json `type` (node16/nodenext only). */
function modeResolver(moduleResolution: ModuleResolutionKind | undefined) {
  const nodeLike =
    moduleResolution === ModuleResolutionKind.Node16 || moduleResolution === ModuleResolutionKind.NodeNext;
  const typeCache = new Map<string, string | undefined>();

  const packageType = (dir: string): string | undefined => {
    if (typeCache.has(dir)) return typeCache.get(dir);
    const pkg = join(dir, "package.json");
    const type = existsSync(pkg)
      ? (JSON.parse(readFileSync(pkg, "utf8")).type ?? "commonjs")
      : dirname(dir) === dir
        ? undefined
        : packageType(dirname(dir));
    typeCache.set(dir, type);
    return type;
  };

  return ({ kind }: Specifier, outFile: string, sourceDir: string): ResolutionMode => {
    if (kind === "require") return ModuleKind.CommonJS;
    if (kind === "dynamic") return ModuleKind.ESNext;
    if (/\.(d\.)?c[jt]s$/.test(outFile)) return ModuleKind.CommonJS;
    if (/\.(d\.)?m[jt]s$/.test(outFile) || !nodeLike) return ModuleKind.ESNext;
    return packageType(sourceDir) === "module" ? ModuleKind.ESNext : ModuleKind.CommonJS;
  };
}

function isRelative(specifier: string): boolean {
  return /^\.\.?([\\/]|$)/.test(specifier);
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
