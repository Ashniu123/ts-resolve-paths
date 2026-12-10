import { SyntaxKind, type Node, type SourceFile } from "typescript/ast";
import {
  isCallExpression,
  isExternalModuleReference,
  isIdentifier,
  isPropertyAccessExpression,
} from "typescript/ast/is";
import type { API } from "typescript/sync";

export interface Specifier {
  /** Unquoted module specifier. */
  text: string;
  /** Range of the specifier inside its quotes. */
  start: number;
  end: number;
  /** `require`-style, `import()` call, or a static import/export/type that follows the file's module format. */
  kind: "require" | "dynamic" | "static";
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
    if (text.includes("require")) collectRequireResolve(file, nodes);
    const seen = new Set<number>();
    return nodes
      .map((node): Specifier => ({
        text: (node as Node & { text: string }).text,
        start: node.getStart(file) + 1,
        end: node.end - 1,
        kind: kindOf(node.parent),
      }))
      .filter((s) => !seen.has(s.start) && seen.add(s.start));
  } finally {
    lease.dispose();
  }
}

function kindOf(parent: Node | undefined): Specifier["kind"] {
  if (parent && isExternalModuleReference(parent)) return "require";
  if (!parent || !isCallExpression(parent)) return "static";
  const callee = parent.expression;
  if (callee.kind === SyntaxKind.ImportKeyword) return "dynamic";
  return (isIdentifier(callee) && callee.text === "require") || isRequireResolve(callee) ? "require" : "static";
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
    if (isCallExpression(node) && isRequireResolve(node.expression) && node.arguments.length > 0) {
      const [arg] = node.arguments;
      if (arg.kind === SyntaxKind.StringLiteral || arg.kind === SyntaxKind.NoSubstitutionTemplateLiteral) out.push(arg);
    }
    node.forEachChild(visit);
  };
  file.forEachChild(visit);
}
