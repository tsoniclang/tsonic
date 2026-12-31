/** [lld]
 * Owns: Preferred spelling of each selected value before native escaping
 * Excludes: Storage decisions, identifier uniqueness and proof of last use
 * Preserve the source binding through transparent operations. Use declared members and callees, then an element or the role of the operation. For an unnamed home use the existing slot producer and its expression. Never infer identity from a name.
 */
import { design } from "../../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { SlotId } from "../../../core/storage/slot.js";

export class Suggestion implements ImplicitlyCopyable {
    readonly stem: string;
    readonly firstSuffix: uint32;
    constructor(stem: string, firstSuffix: uint32) {
        design();
    }
}

/** [lld] Read the operation and its already resolved operands, independent of native syntax. */
export function expressionName(program: Program, code: Verified, id: ExpressionRef): Suggestion {
    design();
}

/** [lld] Use value for the implicit predicate input. For other unnamed bindings use their producer or role. */
export function bindingName(
    program: Program,
    code: Verified,
    makers: Fillers,
    slot: SlotId,
    identity: BodyId,
): Suggestion {
    design();
}
