declare const require: { resolve(id: string, options?: object): string };
export type T = import("./x").X;
export type U = import("@/x").X;
export const a = require /* comment */.resolve("@/x");
export const b = require.resolve("@/x", { paths: [] });
