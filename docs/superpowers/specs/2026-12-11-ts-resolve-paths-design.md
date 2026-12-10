# ts-resolve-paths design

## Why

`resolve-tspaths` rewrites tsconfig `paths` aliases in `tsc` output. It depends on the TS 5/6 JS compiler API and cannot run on TypeScript 7 (Go). `ts-resolve-paths` is a drop-in replacement built on the TS 7.1 API, so migrating means changing `tsc && resolve-tspaths` to `tsc && ts-resolve-paths`.

## Contract

A project emits with `tsc`, then runs `ts-resolve-paths`. Afterwards, every module specifier in the output that is **relative** or **matches a `paths` pattern** and resolves to a project file is rewritten to a relative path with an explicit runtime extension, so `node dist/index.js` runs. Typical company setup: `target: es2024`, `module: esnext`, `moduleResolution: bundler`, extensionless imports in source.

- Rewritten forms: `import`/`export ... from`, `import "x"`, `import("x")`, `require("x")`, `require.resolve("x")`, `import x = require("x")`, `import("x")` types in `.d.ts`. Quote style, multiline imports, and CRLF are preserved.
- Target extension: `.ts/.tsx/.d.ts/.js` → `.js` (`.tsx` → `.jsx` under `jsx: preserve`), `.mts/.d.mts/.mjs` → `.mjs`, `.cts/.d.cts/.cjs` → `.cjs`, `.json` → `.json`. Directory imports become `./dir/index.js`.
- Left untouched: bare packages, including scoped `@scope/pkg` and `@types/x`, even when a catch-all `@*` alias exists (TS resolution falls through to `node_modules`); specifiers TS resolves to an external library; `declare module "x"` augmentations.
- Unresolvable specifiers that are relative or match a `paths` pattern are left unchanged and reported as warnings. `--strict` turns them into exit code 1.
- Idempotent: a second run produces zero changes.
- Static only: no runtime loaders or hooks.

## CLI (same flags as resolve-tspaths)

| Flag                   | Default                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `-p, --project <path>` | `tsconfig.json`, searched upward from cwd                             |
| `-s, --src <path>`     | `compilerOptions.rootDir`, else the tsconfig directory (TS 7 default) |
| `-o, --out <path>`     | `compilerOptions.outDir`, otherwise an error                          |
| `--ext <ext...>`       | `js jsx mjs cjs d.ts d.mts d.cts`                                     |
| `--verbose`            | list every rewrite                                                    |
| `--noEmit`             | report without writing                                                |
| `--strict`             | exit 1 on unresolved specifiers (new)                                 |

The command errors if `paths` is missing, the same as resolve-tspaths.

## API

```ts
import { resolveTsPaths } from "ts-resolve-paths";
const { changes, unresolved } = await resolveTsPaths({ project, src, out, ext, noEmit });
// changes: { file, changes: { original, modified }[] }[]
// unresolved: { file, specifier }[]
```

## Approach

This is a post-processor over the emitted files:

- `typescript/sync`: `api.parseConfigFile`, with `extends` resolved.
- Each output file is parsed with `api.createSourceFile`; `sourceFile.imports` supplies the specifier spans.
- Each specifier is resolved from the mirrored source directory with `api.createModuleResolver(options).resolveModuleName`.
- The resolved source file is mapped to its output path.
- Edits are spliced in and only changed files are written.

Considered and rejected:

- Regex matching as in resolve-tspaths. It misses multiline `import type {`, `.d.ts` handling, and prefix bugs.
- Wrapping `tsc` emit. Larger scope, and not a drop-in.

## Differences from resolve-tspaths (intentional)

- `.d.ts` output gets explicit extensions; hand-written `.d.ts` targets map to the mirrored output path, never into `src/`; `declarationDir` is a second output root.
- CJS output also gets explicit extensions. Node treats them the same at runtime.
- `.d.ts` targets map to `.js` specifiers (upstream emitted `x.d.js`).
- Non-wildcard aliases match exactly (upstream treated `@config` as a prefix of `@configuration/x`).
- Unresolved specifiers produce warnings instead of passing silently.
- The default `src` is TS 7's `rootDir` default (the tsconfig directory), not `"src"`.
