import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { API, CompilerOptions } from "typescript/sync";

export const DEFAULT_EXT = ["js", "jsx", "mjs", "cjs", "d.ts", "d.mts", "d.cts"];

export interface ConfigOptions {
  /** tsconfig path, searched upward from cwd. Default: `tsconfig.json`. */
  project?: string;
  /** Source root. Default: `rootDir`, else the tsconfig directory. */
  src?: string;
  /** Output directory to rewrite. Default: `outDir`. */
  out?: string;
  /** Output file extensions to process. Default: {@link DEFAULT_EXT}. */
  ext?: string[];
}

export interface Config {
  options: CompilerOptions;
  srcDir: string;
  /** Output roots that mirror `srcDir`: outDir, plus declarationDir when set. */
  outDirs: string[];
  ext: string[];
}

export class ConfigError extends Error {}

export function loadConfig(
  api: API,
  { project = "tsconfig.json", src, out, ext = DEFAULT_EXT }: ConfigOptions,
): Config {
  const configFile = findConfigFile(project);
  const { options } = api.parseConfigFile(configFile);
  if (!options.paths) throw new ConfigError(`No "compilerOptions.paths" in ${configFile}`);

  const outDir = out ? resolve(out) : options.outDir;
  if (!outDir)
    throw new ConfigError(`No output directory: set "compilerOptions.outDir" in ${configFile} or pass --out`);
  if (!existsSync(outDir)) throw new ConfigError(`Output directory ${outDir} does not exist. Run tsc first.`);

  const srcDir = resolve(src ?? options.rootDir ?? dirname(configFile));
  const outDirs = [outDir, options.declarationDir].filter((dir): dir is string => !!dir && existsSync(dir));
  return { options, srcDir, outDirs: [...new Set(outDirs)], ext };
}

/** Like `ts.findConfigFile`: the path as given, else the nearest match walking up from cwd. */
function findConfigFile(project: string): string {
  for (let dir = process.cwd(); ; dir = dirname(dir)) {
    const candidate = resolve(dir, project);
    if (existsSync(candidate)) return statSync(candidate).isDirectory() ? join(candidate, "tsconfig.json") : candidate;
    if (dirname(dir) === dir) throw new ConfigError(`Cannot find ${project} from ${process.cwd()}`);
  }
}
