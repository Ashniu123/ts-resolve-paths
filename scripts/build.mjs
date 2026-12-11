// Static self-hosting build: esbuild compiles a bootstrap with `@/` aliases resolved,
// the bootstrap rewrites tsc's output, then the built tool must find nothing left to rewrite.
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { build } from "esbuild";

const node = (...args) =>
  execFileSync(process.execPath, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const step = (label, out) => console.log(`${label}: ${out.trim()}`);

rmSync("dist", { recursive: true, force: true });
rmSync(".bootstrap", { recursive: true, force: true });

await build({
  entryPoints: ["src/cli.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  logLevel: "warning",
  outfile: ".bootstrap/cli.js",
});
node("node_modules/typescript/bin/tsc", "-p", ".");
step("bootstrap", node(".bootstrap/cli.js", "--strict"));

const check = node("dist/cli.js", "--noEmit", "--strict");
step("fixed point", check);
if (!check.includes("Would rewrite 0 ")) throw new Error("dist/cli.js does not reproduce its own build");
