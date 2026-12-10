import { value } from "@scope/pkg";
// @ts-expect-error TS6137: intentional literal @types import to test external preservation.
import type { Shape } from "@types/x";
import { config } from "@config";
import { suffix } from "@configuration/x";
export type { Shape };
console.log(value + config + suffix);
