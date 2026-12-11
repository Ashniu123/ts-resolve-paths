import { assertTypeScript } from "@/typescript";
import type { ResolveTsPathsOptions, ResolveTsPathsResult } from "@/run";

export { ConfigError, DEFAULT_EXT } from "@/config";
export type { FileChange, ResolveTsPathsOptions, ResolveTsPathsResult, Unresolved } from "@/run";

/** Rewrite path aliases (and extensionless relative imports) in tsc output to relative paths. */
export async function resolveTsPaths(options: ResolveTsPathsOptions = {}): Promise<ResolveTsPathsResult> {
  assertTypeScript();
  const { run } = await import("@/run");
  return run(options);
}
