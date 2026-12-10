Opt-in comparison against upstream; excluded from Vitest. Requires npm registry
access and a built CLI:

```sh
pnpm build
bash test/parity/run.sh
# Or another flat fixture, for example:
bash test/parity/run.sh declarations
```

The script copies the same static fixture into two fresh temporary projects,
installs `typescript@6` and `resolve-tspaths` in a separate temporary tool directory,
then compares their emitted output against the local TS 7 compiler and CLI.
It prints a recursive unified diff and exits 0 for identical output, 1 for
differences, or another nonzero status for setup/tool failures. Temporary files
are removed on exit. No repository dependencies are changed.

Review differences rather than treating upstream as the oracle. The contract
intentionally differs for explicit CJS extensions, `.d.ts` targets (`x.js`, not
`x.d.js`), exact non-wildcard aliases, unresolved diagnostics, and default source
root. Compiler emit differences can also appear. The default `esm` fixture has
no external dependencies; fixtures that need packages include local fake ones.
The nested-config fixture is covered by Vitest, not this flat-project script.
