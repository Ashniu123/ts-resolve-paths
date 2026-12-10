// Static self-hosting build: esbuild compiles a bootstrap with `@/` aliases resolved,
// the bootstrap rewrites tsc's output, then the built tool must find nothing left to rewrite.
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";

const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const step = (label, out) => console.log(`${label}: ${out.trim()}`);

rmSync("dist", { recursive: true, force: true });
rmSync(".bootstrap", { recursive: true, force: true });

run(
  process.execPath,
  "node_modules/esbuild/bin/esbuild",
  "src/cli.ts",
  "--bundle",
  "--platform=node",
  "--format=esm",
  "--packages=external",
  "--log-level=warning",
  "--outfile=.bootstrap/cli.js",
);
run(process.execPath, "node_modules/typescript/bin/tsc", "-p", ".");
step("bootstrap", run(process.execPath, ".bootstrap/cli.js", "--strict"));

const check = run(process.execPath, "dist/cli.js", "--noEmit", "--strict");
step("fixed point", check);
if (!check.includes("Would rewrite 0 ")) throw new Error("dist/cli.js does not reproduce its own build");
