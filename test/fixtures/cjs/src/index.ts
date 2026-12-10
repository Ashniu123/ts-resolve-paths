declare const require: { (id: string): { value: string }; resolve(id: string): string };
import x = require("@/x");
console.log(x.value, require("@/x").value, require.resolve("@/x").endsWith("/x.js"));
