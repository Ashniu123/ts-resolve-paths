// Regressions for findings from the independent code review.
import { describe, expect, test } from "vitest";
import { command, project } from "./helpers.js";

const ok = (result: { code: number; stderr: string }) => expect(result, result.stderr).toMatchObject({ code: 0 });

describe("review regressions", () => {
  test("declarationDir beside outDir is rewritten relative to itself", async () => {
    const p = await project("declaration-dir");
    ok(await p.cli());
    const types = await p.files("types");
    expect(types["index.d.ts"]).toContain('from "./x.js"');
    expect(types["index.d.ts"]).toContain('from "./y.js"');
    expect((await p.files())["index.js"]).toContain('from "./x.js"');
    expect((await p.node()).stdout).toBe("decl-dir\n");
  });

  test("declarationDir nested inside outDir", async () => {
    const p = await project("declaration-dir", { config: "tsconfig.nested.json" });
    const result = await p.cli(["-p", "tsconfig.nested.json"]);
    ok(result);
    expect(result.stderr).toBe("");
    expect(result.files["types/index.d.ts"]).toContain('from "./x.js"');
    expect(result.files["index.js"]).toContain('from "./x.js"');
  });

  test("allowJs: .d.ts beside .js maps to dist, and .jsx emitted as .js", async () => {
    const p = await project("allow-js");
    const result = await p.cli();
    ok(result);
    expect(result.files["index.js"]).toContain('from "./x.js"');
    expect(result.files["index.js"]).toContain('from "./c.js"');
    expect((await p.node()).stdout).toBe("js jsx\n");
  });

  test("nodenext: import types in .d.cts resolve in CommonJS mode; require.resolve variants", async () => {
    const p = await project("nodenext-cjs");
    const result = await p.cli(["--strict"]);
    ok(result);
    expect(result.files["index.d.cts"]).toContain('import("./x.js").X');
    expect(result.files["index.d.cts"]).not.toContain("@/x");
    expect(result.files["index.cjs"]).toContain('require /* comment */.resolve("./x.js")');
    expect(result.files["index.cjs"]).toContain('require.resolve("./x.js", { paths: [] })');
  });

  test("escapes quotes, accepts backslash specifiers, and keeps `..name` directories inside outDir", async () => {
    const p = await project("odd-paths");
    await p.write(
      "dist/index.js",
      "import { d } from '@/..data/x';\nimport { q } from '@/a\\'b';\nimport { y } from '.\\\\y';\nconsole.log(d, q, y);\n",
    );
    const result = await p.cli(["--strict"]);
    ok(result);
    expect(result.files["index.js"]).toBe(
      "import { d } from './..data/x.js';\nimport { q } from './a\\'b.js';\nimport { y } from './y.js';\nconsole.log(d, q, y);\n",
    );
    const run = await command(process.execPath, ["dist/index.js"], p.cwd);
    ok(run);
    expect(run.stdout).toBe("dotdot quote backslash\n");
  });
});
