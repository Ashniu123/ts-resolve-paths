# ts-resolve-paths

Rewrites tsconfig `paths` aliases in `tsc` output to relative paths, statically, at build time. Built on the TypeScript 7.1+ (Go) API as a drop-in replacement for [`resolve-tspaths`](https://github.com/benyap/resolve-tspaths), which needs the pre-7 JS compiler API.

```diff
- "build": "tsc && resolve-tspaths"
+ "build": "tsc && ts-resolve-paths"
```

## Install

```sh
pnpm add -D ts-resolve-paths typescript@^7.1
```

`typescript` is a peer dependency (`>=7.1.0-rc`). Node 22+.

## What it does

Given `"paths": { "@/*": ["./src/*"] }` and source written with extensionless imports (`moduleResolution: "bundler"`):

```ts
// src/index.ts
import { x } from "@/lib";
import data from "@/data.json" with { type: "json" };
export { y } from "./lib/y";
```

`tsc && ts-resolve-paths` leaves `dist/index.js` runnable by Node:

```js
import { x } from "./lib/index.js";
import data from "./data.json" with { type: "json" };
export { y } from "./lib/y.js";
```

Each relative or aliased specifier is resolved by TypeScript's own module resolver, then mapped to its emitted file. This covers `import`/`export`, `import()`, `require()`, `require.resolve()`, `import x = require()`, and `import("x")` types in `.d.ts`. Package imports such as `@scope/pkg` are never touched. `declarationDir` is handled alongside `outDir`. Running the tool twice is a no-op.

## CLI

| Flag                   | Default                                                  |
| ---------------------- | -------------------------------------------------------- |
| `-p, --project <path>` | `tsconfig.json`, searched upward from cwd                |
| `-s, --src <path>`     | `compilerOptions.rootDir`, else the tsconfig dir         |
| `-o, --out <path>`     | `compilerOptions.outDir`                                 |
| `--ext <ext...>`       | `js mjs cjs d.ts d.mts d.cts`                            |
| `--verbose`            | List every rewrite                                       |
| `--noEmit`             | Report changes without writing                           |
| `--strict`             | Exit 1 if a relative or aliased import can't be resolved |

## API

```ts
import { resolveTsPaths } from "ts-resolve-paths";

const { changes, unresolved } = await resolveTsPaths({ project: "tsconfig.build.json" });
```

`changes` is `{ file, changes: { original, modified }[] }[]`; `unresolved` is `{ file, specifier }[]`.

## Differences from resolve-tspaths

- Imports are found with TypeScript's parser instead of regexes, so multiline `import type { ... }`, CRLF files, and `import("x")` types are handled, and text inside comments and strings is left alone (resolve-tspaths rewrote `// ... from '@lib/x'` in comments). Regex-based dist checkers may flag those untouched comments; `--strict` makes such checkers unnecessary.
- `.d.ts` targets become `./x.js`, not `./x.d.js`.
- An alias without `*` matches exactly: `@config` no longer matches `@configuration/x`.
- Unresolved specifiers print a warning (and fail with `--strict`) instead of passing silently.
- `--src` defaults to TypeScript 7's `rootDir` default, the tsconfig directory, rather than `src`.
- `.d.ts` files get explicit extensions too (`./x.js`), so they also work for `nodenext` consumers. On ESM projects the `.js` output is otherwise identical (checked by `test/parity/run.sh`).
- Imports of hand-written `.d.ts` files point at the mirrored path in the output, never back into `src/`. Copy those files alongside if consumers need them.
- `declarationDir` and `jsx: "preserve"` output (`.jsx`) are processed.
- CommonJS output also gets explicit extensions (`require("./x.js")`), which Node treats identically.

## License

MIT
