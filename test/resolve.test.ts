import { rename } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { project } from "./helpers.js";

function success(result: { code: number; stderr: string }) {
  expect(result, result.stderr).toMatchObject({ code: 0 });
}
function reportedChanges(text: string, count: number) {
  // Wording is not contractual; accept either "0 changes" or "changed 0".
  expect(text).toMatch(
    new RegExp(
      `(?:\\b${count}\\s+(?:\\w+\\s+){0,3}(?:chang|rewrit|rewrot)|(?:chang|rewrit|rewrot)\\w*(?:\\s+\\w+){0,3}\\s+${count}\\b)`,
      "i",
    ),
  );
}

describe("emitted module specifiers", () => {
  test("ESM aliases, relative paths, directories, JSON, exports, and dynamic imports run in Node", async () => {
    const p = await project("esm");
    const result = await p.cli();
    success(result);
    expect(result.files["dir/index.js"]).toContain('from "../x.js"');
    expect(result.files["index.js"]).toMatchInlineSnapshot(`
      "import { a } from \"./x.js\";
      import { b } from \"./dir/index.js\";
      import data from \"./data.json\" with { type: \"json\" };
      import { c } from \"./relative.js\";
      import { d } from \"./local-dir/index.js\";
      import { e } from \"./already.js\";
      import \"./side-effect.js\";
      export * from \"./x.js\";
      export { b } from \"./dir/index.js\";
      console.log([a, b, data.value, c, d, e, (await import(\"./dynamic.js\")).value].join(\"|\"));
      "
    `);
    const runtime = await p.node();
    success(runtime);
    expect(runtime.stdout).toBe("side-effect\nalias|directory|json|relative|local-directory|already|dynamic\n");
  });

  test.each(["packages", "packages-catch-all"])(
    "%s: external scoped packages and exact alias boundaries",
    async (name) => {
      const p = await project(name);
      const result = await p.cli();
      success(result);
      expect(result.files["index.js"]).toContain('from "@scope/pkg"');
      expect(result.files["index.js"]).toContain('from "@configuration/x"');
      expect(result.files["index.js"]).toContain('from "./config.js"');
      expect(result.files["index.d.ts"]).toContain('from "@types/x"');
      expect(result.stderr).not.toMatch(/warn|unresolved/i);
      const runtime = await p.node();
      success(runtime);
      expect(runtime.stdout).toBe("scoped|config|exact\n");
    },
  );

  test("declaration imports, multiline type imports, ImportType, and .d.ts targets", async () => {
    const p = await project("declarations");
    // tsc can collapse multiline type imports; preserve a valid emitted form for this probe.
    await p.write(
      "dist/index.d.ts",
      'import type { A } from "@/x";\nimport type {\n  B,\n} from "@/x";\nimport type { Ambient } from "@/ambient";\nexport type { A, B, Ambient };\nexport type Module = typeof import("@/x");\n',
    );
    const result = await p.cli();
    success(result);
    expect(result.files["index.d.ts"]).toMatchInlineSnapshot(`
      "import type { A } from \"./x.js\";
      import type {
        B,
      } from \"./x.js\";
      import type { Ambient } from \"./ambient.js\";
      export type { A, B, Ambient };
      export type Module = typeof import(\"./x.js\");
      "
    `);
    expect(result.files["index.d.ts"]).not.toContain(".d.js");
  });

  test("CommonJS require, require.resolve, and emitted import-equals run in Node", async () => {
    const p = await project("cjs");
    const before = await p.files();
    expect(before["index.js"]).toContain('require("@/x")');
    expect(before["index.js"]).toContain('require.resolve("@/x")');
    const result = await p.cli();
    success(result);
    expect(result.files["index.js"]).toContain('const x = require("./x.js")');
    expect(result.files["index.js"]).toContain('require("./x.js").value');
    expect(result.files["index.js"]).toContain('require.resolve("./x.js")');
    const runtime = await p.node();
    success(runtime);
    expect(runtime.stdout).toBe("cjs cjs true\n");
  });

  test("maps .mts/.cts and declaration targets to .mjs/.cjs", async () => {
    const p = await project("extensions");
    const result = await p.cli();
    success(result);
    expect(result.files["index.mjs"]).toContain('from "./x.mjs"');
    expect(result.files["main.cjs"]).toContain('require("./other.cjs")');
    for (const [file, output] of [
      ["dist/index.mjs", "mts\n"],
      ["dist/main.cjs", "cts\n"],
    ]) {
      const runtime = await p.node(file);
      success(runtime);
      expect(runtime.stdout).toBe(output);
    }
    expect(result.files["types.d.mts"]).toContain('from "./ambient.mjs"');
    expect(result.files["types.d.cts"]).toContain('from "./ambient.cjs"');
  });

  test("preserved JSX uses .jsx", async () => {
    const p = await project("jsx");
    const result = await p.cli();
    success(result);
    expect(result.files["index.js"]).toContain('from "./view.jsx"');
  });

  test("preserves single quotes, CRLF, and declare-module augmentation names", async () => {
    const p = await project("simple");
    await p.write("dist/index.js", "import { value } from '@/x';\r\nconsole.log(value);\r\n");
    await p.write(
      "dist/index.d.ts",
      "import type { value } from '@/x';\r\ndeclare module '@/x' { interface Extra {} }\r\nexport type Value = typeof value;\r\n",
    );
    const result = await p.cli();
    success(result);
    expect(result.files["index.js"]).toBe("import { value } from './x.js';\r\nconsole.log(value);\r\n");
    expect(result.files["index.d.ts"]).toBe(
      "import type { value } from './x.js';\r\ndeclare module '@/x' { interface Extra {} }\r\nexport type Value = typeof value;\r\n",
    );
    const runtime = await p.node();
    success(runtime);
    expect(runtime.stdout).toBe("ok\n");
  });
});

describe("configuration and CLI", () => {
  test("inherits paths, rootDir, and outDir from a config two levels above", async () => {
    const p = await project("nested", { cwd: "apps/app" });
    const result = await p.cli();
    success(result);
    expect(result.files["index.js"]).toContain('from "./x.js"');
    const runtime = await p.node();
    success(runtime);
    expect(runtime.stdout).toBe("nested\n");
  });

  test("defaults src to the config directory when rootDir is omitted", async () => {
    const p = await project("root-default");
    const result = await p.cli();
    success(result);
    expect(result.files["index.js"]).toContain('from "./x.js"');
    const runtime = await p.node();
    success(runtime);
    expect(runtime.stdout).toBe("root\n");
  });

  test.each([false, true])("unresolved aliases and relatives remain unchanged (strict=%s)", async (strict) => {
    const p = await project("simple");
    const source = 'import "@/missing";\nimport "./missing-relative";\n';
    await p.write("dist/unresolved.js", source);
    const result = await p.cli(strict ? ["--strict"] : []);
    expect(result.code).toBe(strict ? 1 : 0);
    expect(result.files["unresolved.js"]).toBe(source);
    expect(result.stderr).toContain("@/missing");
    expect(result.stderr).toContain("./missing-relative");
    expect(result.stderr).toMatch(/warn|unresolved|cannot resolve|could not resolve/i);
  });

  test("--noEmit reports proposed rewrites without changing any emitted file", async () => {
    const p = await project("simple");
    const before = await p.files();
    const result = await p.cli(["--noEmit"]);
    success(result);
    expect(result.files).toEqual(before);
    reportedChanges(result.stdout + result.stderr, 1);
  });

  test.each(["-p", "--project"])("%s accepts a custom config filename", async (flag) => {
    const p = await project("simple");
    await rename(join(p.cwd, "tsconfig.json"), join(p.cwd, "custom.json"));
    const result = await p.cli([flag, "custom.json"]);
    success(result);
    expect(result.files["index.js"]).toContain('from "./x.js"');
  });

  test.each([
    ["-s", "-o"],
    ["--src", "--out"],
  ])("%s and %s override configured directories", async (srcFlag, outFlag) => {
    const p = await project("simple");
    await rename(join(p.cwd, "src"), join(p.cwd, "source"));
    await rename(join(p.cwd, "dist"), join(p.cwd, "output"));
    // Update only paths: stale rootDir/outDir must be superseded by the flags.
    await p.write(
      "tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          module: "esnext",
          moduleResolution: "bundler",
          rootDir: "src",
          outDir: "dist",
          paths: { "@/*": ["./source/*"] },
        },
      }),
    );
    const result = await p.cli([srcFlag, "source", outFlag, "output"], "output");
    success(result);
    expect(result.files["index.js"]).toContain('from "./x.js"');
    const runtime = await p.node("output/index.js");
    success(runtime);
    expect(runtime.stdout).toBe("ok\n");
  });

  test("--ext js leaves declarations, .mjs, and .cjs byte-identical", async () => {
    const p = await project("declarations");
    await p.write("dist/probe.js", 'export * from "@/x";\n');
    await p.write("dist/probe.mjs", 'export * from "@/x";\n');
    await p.write("dist/probe.cjs", 'require("@/x");\n');
    const before = await p.files();
    const result = await p.cli(["--ext", "js"]);
    success(result);
    expect(result.files["probe.js"]).toBe('export * from "./x.js";\n');
    for (const file of Object.keys(before).filter((file) => !file.endsWith(".js"))) {
      expect(result.files[file]).toBe(before[file]);
    }
  });

  test("--verbose lists rewrites, then a second run reports zero and preserves every byte", async () => {
    const p = await project("simple");
    const first = await p.cli(["--verbose"]);
    success(first);
    expect(first.stdout + first.stderr).toContain("@/x");
    expect(first.stdout + first.stderr).toContain("./x.js");
    const second = await p.cli();
    success(second);
    reportedChanges(second.stdout + second.stderr, 0);
    expect(second.files).toEqual(first.files);
  });

  test("searches upward from cwd for tsconfig.json", async () => {
    const p = await project("simple");
    const result = await p.cli([], "dist", join(p.cwd, "src"));
    success(result);
    expect(result.files["index.js"]).toContain('from "./x.js"');
  });

  test("missing paths produces a nonzero exit and diagnostic", async () => {
    const p = await project("no-paths");
    const result = await p.cli();
    expect(result.code).not.toBe(0);
    expect(result.stderr).toMatch(/paths/i);
  });

  test("missing outDir without an override is an error", async () => {
    const p = await project("simple");
    await p.write(
      "tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          rootDir: "src",
          paths: { "@/*": ["./src/*"] },
        },
      }),
    );
    const result = await p.cli();
    expect(result.code).not.toBe(0);
    expect(result.stderr).toMatch(/outDir|output|out directory/i);
  });
});

test("programmatic API returns structured changes and unresolved specifiers", async () => {
  const p = await project("simple");
  await p.write("dist/unresolved.js", 'import "@/missing";\n');
  const result = await p.api();
  success(result);
  const report = JSON.parse(result.stdout.trim().split("\n").at(-1)!);
  expect(report).toMatchObject({
    changes: expect.arrayContaining([
      {
        file: expect.stringMatching(/index\.js$/),
        changes: expect.arrayContaining([{ original: "@/x", modified: "./x.js" }]),
      },
    ]),
    unresolved: expect.arrayContaining([{ file: expect.stringMatching(/unresolved\.js$/), specifier: "@/missing" }]),
  });
  expect((await p.files())["index.js"]).toContain('from "./x.js"');
  const runtime = await p.node();
  success(runtime);
  expect(runtime.stdout).toBe("ok\n");
});

test("API noEmit reports changes without writes and is idempotent after applying", async () => {
  const p = await project("simple");
  const before = await p.files();
  const preview = await p.api({ noEmit: true, ext: ["js"] });
  success(preview);
  const proposed = JSON.parse(preview.stdout.trim().split("\n").at(-1)!);
  expect(proposed.changes).toEqual(
    expect.arrayContaining([expect.objectContaining({ changes: [{ original: "@/x", modified: "./x.js" }] })]),
  );
  expect(proposed.unresolved).toEqual([]);
  expect(await p.files()).toEqual(before);
  success(await p.api());
  const applied = await p.files();
  const second = await p.api();
  success(second);
  expect(JSON.parse(second.stdout.trim().split("\n").at(-1)!)).toMatchObject({ changes: [], unresolved: [] });
  expect(await p.files()).toEqual(applied);
});
