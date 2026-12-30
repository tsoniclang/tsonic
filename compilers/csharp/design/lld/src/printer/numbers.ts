import { design } from "../../design.js";
import type { Literal } from "../tree/expression.js";

import type { Symbols } from "./types.js";

/** [lld]
 * Print a finite floating literal at its selected width, preserving the sign
 * of zero. A null symbol table means an attribute constant. For non-finite
 * values use named constants there and the original bit pattern elsewhere.
 */
export function numberText(value: Literal, symbols: Symbols | null): string {
    design();
}
