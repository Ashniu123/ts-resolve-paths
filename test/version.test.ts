// Installs the built package next to an old (or missing) `typescript` and checks the error.
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { command, repo } from "./helpers.js";

const dirs: string[] = [];
afterEach(() => Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))));

async function install(typescriptVersion?: string) {
  const root = await mkdtemp(join(tmpdir(), "ts-resolve-paths-version-"));
  dirs.push(root);
  const modules = join(root, "node_modules");
  const pkg = join(modules, "ts-resolve-paths");
  await mkdir(join(modules, "@commander-js"), { recursive: true });
  await cp(join(repo, "dist"), join(pkg, "dist"), { recursive: true });
  await cp(join(repo, "package.json"), join(pkg, "package.json"));
  await symlink(join(repo, "node_modules/commander"), join(modules, "commander"), "junction");
  await symlink(
    join(repo, "node_modules/@commander-js/extra-typings"),
    join(modules, "@commander-js/extra-typings"),
    "junction",
  );
  if (typescriptVersion) {
    await mkdir(join(modules, "typescript"));
    await writeFile(
      join(modules, "typescript/package.json"),
      JSON.stringify({ name: "typescript", version: typescriptVersion }),
    );
  }
  return command(process.execPath, [join(pkg, "dist/cli.js")], root);
}

test.each(["6.0.3", "5.9.3", "7.0.2"])("TypeScript %s gets a clear error", async (version) => {
  const result = await install(version);
  expect(result.code).toBe(1);
  expect(result.stderr).toBe(
    `error: ts-resolve-paths needs TypeScript >= 7.1 (found ${version}). For TypeScript 6 and earlier, use resolve-tspaths.\n`,
  );
});

test("missing TypeScript gets a clear error", async () => {
  const result = await install();
  expect(result.code).toBe(1);
  expect(result.stderr).toBe("error: ts-resolve-paths needs TypeScript >= 7.1, but `typescript` is not installed.\n");
});
