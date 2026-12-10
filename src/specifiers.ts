import {
  isCallExpression,
  isExternalModuleReference,
  isIdentifier,
  isPropertyAccessExpression,
} from "typescript/ast/is";
import type { Node, SourceFile } from "typescript/ast";
import { type API, ModuleKind, type ResolutionMode } from "typescript/sync";

export interface Specifier {
  /** Unquoted module specifier. */
  text: string;
  /** Range of the specifier inside its quotes. */
  start: number;
  end: number;
  mode: ResolutionMode;
}

/**
 * Every module specifier in a file: static and dynamic imports, exports, `require`,
 * `import x = require`, `import("x")` types and `require.resolve`.
 */
export function findSpecifiers(api: API, fileName: string, text: string): Specifier[] {
  const lease = api.createSourceFile(fileName, text);
  try {
    const file = lease.sourceFile;
    const nodes = [...file.imports];
    if (text.includes("require.resolve")) collectRequireResolve(file, nodes);
    const seen = new Set<number>();
    return nodes
      .map((node): Specifier => ({
        text: (node as Node & { text: string }).text,
        start: node.getStart(file) + 1,
        end: node.end - 1,
        mode: isRequire(node.parent) ? ModuleKind.CommonJS : ModuleKind.ESNext,
      }))
      .filter((s) => !seen.has(s.start) && seen.add(s.start));
  } finally {
    lease.dispose();
  }
}

function isRequire(node: Node | undefined): boolean {
  if (!node) return false;
  if (isExternalModuleReference(node)) return true;
  if (!isCallExpression(node)) return false;
  const callee = node.expression;
  if (isIdentifier(callee)) return callee.text === "require";
  return isRequireResolve(callee);
}

function isRequireResolve(callee: Node): boolean {
  return (
    isPropertyAccessExpression(callee) &&
    isIdentifier(callee.expression) &&
    callee.expression.text === "require" &&
    isIdentifier(callee.name) &&
    callee.name.text === "resolve"
  );
}

function collectRequireResolve(file: SourceFile, out: Node[]): void {
  const visit = (node: Node): undefined => {
    if (isCallExpression(node) && isRequireResolve(node.expression) && node.arguments.length === 1) {
      const [arg] = node.arguments;
      if ("text" in arg) out.push(arg);
    }
    node.forEachChild(visit);
  };
  file.forEachChild(visit);
}
