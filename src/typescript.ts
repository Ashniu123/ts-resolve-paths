import { createRequire } from "node:module";
import { ConfigError } from "@/config";

/** Fails with a clear message when the installed `typescript` predates the 7.1 API. */
export function assertTypeScript(): void {
  let version: string;
  try {
    version = createRequire(import.meta.url)("typescript/package.json").version;
  } catch {
    throw new ConfigError("ts-resolve-paths needs TypeScript >= 7.1, but `typescript` is not installed.");
  }
  const [major, minor] = version.split(".").map(Number);
  if (major < 7 || (major === 7 && minor < 1)) {
    throw new ConfigError(
      `ts-resolve-paths needs TypeScript >= 7.1 (found ${version}). For TypeScript 6 and earlier, use resolve-tspaths.`,
    );
  }
}
