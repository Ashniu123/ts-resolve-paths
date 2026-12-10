#!/usr/bin/env node
import { createRequire } from "node:module";
import { relative } from "node:path";
import { Command } from "@commander-js/extra-typings";
import { ConfigError, DEFAULT_EXT, resolveTsPaths } from "@/index";

const { version } = createRequire(import.meta.url)("../package.json");

const opts = new Command("ts-resolve-paths")
  .description("Rewrite tsconfig path aliases in tsc output to relative paths.")
  .version(version)
  .option("-p, --project <path>", "path to tsconfig.json", "tsconfig.json")
  .option("-s, --src <path>", "source root (default: rootDir, else the tsconfig directory)")
  .option("-o, --out <path>", "output directory to rewrite (default: outDir)")
  .option("--ext <extensions...>", "output file extensions to process", DEFAULT_EXT)
  .option("--verbose", "list every rewrite")
  .option("--noEmit", "report changes without writing files")
  .option("--strict", "exit with code 1 if a relative or aliased specifier cannot be resolved")
  .parse()
  .opts();

const show = (file: string) => relative(process.cwd(), file);

try {
  const { changes, unresolved } = await resolveTsPaths(opts);
  for (const { file, specifier } of unresolved) console.warn(`warning: cannot resolve "${specifier}" in ${show(file)}`);
  if (opts.verbose) {
    for (const { file, changes: edits } of changes) {
      for (const { original, modified } of edits) console.log(`${show(file)}: ${original} -> ${modified}`);
    }
  }
  const count = changes.reduce((n, c) => n + c.changes.length, 0);
  console.log(`${opts.noEmit ? "Would rewrite" : "Rewrote"} ${count} specifier(s) in ${changes.length} file(s).`);
  if (opts.strict && unresolved.length) process.exitCode = 1;
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  console.error(`error: ${error.message}`);
  process.exitCode = 1;
}
