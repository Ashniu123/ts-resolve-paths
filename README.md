# ts-resolve-paths

Make `tsc` output runnable when your source uses tsconfig `paths` aliases and extensionless imports.

`tsc` never rewrites module specifiers, so `import { db } from "@/lib/db"` reaches `dist/` unchanged, and Node can't resolve it. `ts-resolve-paths` runs after `tsc` and rewrites every aliased or relative specifier into the relative, extension-full path Node expects. It works statically, on the emitted files, so nothing runs at runtime: no loaders, no `--import` hooks, no `tsconfig-paths/register`.

It is built for TypeScript 7 (the Go compiler) and uses TypeScript's own config parser, module resolver and syntax tree through the TypeScript 7.1 API.

```json
{ "scripts": { "build": "tsc && ts-resolve-paths" } }
```

## Install

```sh
npm i -D ts-resolve-paths typescript@^7.1
```

Requires Node 22+. `typescript` is a peer dependency (`>=7.1`, including the 7.1 RC). With TypeScript 6 or earlier installed, the tool exits with an error; use [`resolve-tspaths`](https://github.com/benyap/resolve-tspaths) there.

## Example

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "rootDir": "src",
    "outDir": "dist",
    "resolveJsonModule": true,
    "paths": { "@/*": ["./src/*"] },
  },
}
```

```ts
// src/index.ts
import { db } from "@/lib/db";
import config from "@/config.json" with { type: "json" };
export { handler } from "./routes";
```

After `tsc && ts-resolve-paths`, `dist/index.js` runs under Node:

```js
import { db } from "./lib/db.js";
import config from "./config.json" with { type: "json" };
export { handler } from "./routes/index.js";
```

## How it works

1. Reads your tsconfig with TypeScript, so `extends`, `paths`, `rootDir`, `outDir` and `declarationDir` match what `tsc` used.
2. Parses each emitted `.js`, `.mjs`, `.cjs`, `.jsx` and `.d.ts` file and collects its module specifiers:
   - `import` and `export ... from`
   - `import()`
   - `require()` and `require.resolve()`
   - `import x = require()`
   - `import("x")` types
3. Resolves each relative or aliased specifier with TypeScript's module resolver, using the same resolution mode `tsc` would. Then it points the specifier at the file `tsc` emitted.
4. Writes only the files that changed. Quote style, line endings and comments are kept as they were.

Package imports, `@scope/pkg` included, are never touched, even when an alias like `@*` exists. Running the tool twice is a no-op.

If an aliased or relative specifier can't be resolved, `ts-resolve-paths` prints a warning, and with `--strict` the build fails, so a broken import never reaches production unnoticed.

## CLI

```sh
ts-resolve-paths [options]
```

| Option                 | Default                                                  |
| ---------------------- | -------------------------------------------------------- |
| `-p, --project <path>` | `tsconfig.json`, searched upward from cwd                |
| `-s, --src <path>`     | `rootDir`, else the tsconfig directory                   |
| `-o, --out <path>`     | `outDir`                                                 |
| `--ext <ext...>`       | `js jsx mjs cjs d.ts d.mts d.cts`                        |
| `--strict`             | Exit 1 if a relative or aliased import can't be resolved |
| `--verbose`            | List every rewrite                                       |
| `--noEmit`             | Report changes without writing                           |

## API

```ts
import { resolveTsPaths } from "ts-resolve-paths";

const { changes, unresolved } = await resolveTsPaths({ project: "tsconfig.build.json", noEmit: true });
// changes:    { file, changes: { original, modified }[] }[]
// unresolved: { file, specifier }[]
```

## Migrating from resolve-tspaths

[`resolve-tspaths`](https://github.com/benyap/resolve-tspaths) solved this problem for TypeScript 6 and earlier, and depends on their JavaScript compiler API. `ts-resolve-paths` accepts the same options and exports a `resolveTsPaths` function, so migrating means replacing the command:

```diff
- "build": "tsc && resolve-tspaths"
+ "build": "tsc && ts-resolve-paths"
```

The behaviour differs in a few places:

- Comments are not rewritten. resolve-tspaths matched imports with regexes and also changed `// ... from '@/x'` inside comments. Any regex-based check of your `dist` may now flag those comments; `--strict` replaces such checks.
- Multiline `import type { ... }`, CRLF files and `import("x")` types are rewritten.
- `.d.ts` and CommonJS output get explicit extensions too, and a `.d.ts` target becomes `./x.js` rather than `./x.d.js`.
- An alias without `*` matches exactly: `@config` doesn't match `@configuration/x`.
- `--src` defaults to TypeScript 7's `rootDir` default, the tsconfig directory, rather than `src`.
- `declarationDir` and `jsx: "preserve"` output are processed.

## License

MIT
