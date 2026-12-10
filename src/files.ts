import { readdirSync } from "node:fs";
import { join } from "node:path";

/** Files under `dir` whose name ends in one of `ext` (e.g. `js`, `d.ts`). */
export function listFiles(dir: string, ext: string[]): string[] {
  const suffixes = ext.map((e) => `.${e.replace(/^\./, "")}`);
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && suffixes.some((s) => entry.name.endsWith(s)))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
}
