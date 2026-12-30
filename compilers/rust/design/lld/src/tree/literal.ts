/** [lld]
 * Owns: Numbers, texts, truth values.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { NumericBits } from "@platform/bits";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Type } from "./type.js";

export class Literal implements ImplicitlyCopyable {
    readonly type: Type;
    readonly bits: NumericBits;

    constructor(type: Type, bits: NumericBits) {
        design();
    }
}

export function smallLiteral(type: Type, value: uint32): Literal {
    design();
}

export class Character implements ImplicitlyCopyable {
    readonly scalar: uint32;
    constructor(scalar: uint32) {
        design();
    }
}
