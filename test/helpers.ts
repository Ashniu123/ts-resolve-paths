import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach } from "vitest";

export const repo = fileURLToPath(new URL("../", import.meta.url));
const temporary: string[] = [];
afterEach(async () => {
  await Promise.all(temporary.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

export function command(file: string, args: string[], cwd: string) {
  return new Promise<{ stdout: string; stderr: string; code: number }>((done, reject) => {
    execFile(file, args, { cwd, encoding: "utf8", timeout: 60_000 }, (error, stdout, stderr) => {
      if (error && typeof error.code !== "number") return reject(error);
      done({ stdout, stderr, code: error && typeof error.code === "number" ? error.code : 0 });
    });
  });
}

export async function emitted(directory: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  async function walk(dir: string, prefix = "") {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const key = prefix + entry.name;
      if (entry.isDirectory()) await walk(join(dir, entry.name), key + "/");
      else files[key] = await readFile(join(dir, entry.name), "utf8");
    }
  }
  await walk(directory);
  return files;
}

export async function project(name: string, options: { cwd?: string; config?: string } = {}) {
  const root = await mkdtemp(join(tmpdir(), "ts-resolve-paths-"));
  temporary.push(root);
  await cp(join(repo, "test/fixtures", name), root, { recursive: true });
  const cwd = join(root, options.cwd ?? ".");
  const config = options.config ?? "tsconfig.json";
  const compiled = await command(process.execPath, [join(repo, "node_modules/typescript/bin/tsc"), "-p", config], cwd);
  if (compiled.code !== 0) throw new Error(`Fixture ${name} did not compile:\n${compiled.stdout}${compiled.stderr}`);
  return {
    root,
    cwd,
    files: (out = "dist") => emitted(resolve(cwd, out)),
    async write(path: string, text: string) {
      const target = resolve(cwd, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, text);
    },
    async cli(flags: string[] = [], out = "dist", runCwd = cwd) {
      const result = await command(process.execPath, [join(repo, "dist/cli.js"), ...flags], runCwd);
      return { ...result, files: await emitted(resolve(cwd, out)) };
    },
    node: (file = "dist/index.js") => command(process.execPath, [file], cwd),
    api: (options: Record<string, unknown> = {}) =>
      command(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          "const { resolveTsPaths } = await import(process.argv[1]); console.log(JSON.stringify(await resolveTsPaths(JSON.parse(process.argv[2]))));",
          pathToFileURL(join(repo, "dist/index.js")).href,
          JSON.stringify({ project: resolve(cwd, config), ...options }),
        ],
        cwd,
      ),
  };
}
