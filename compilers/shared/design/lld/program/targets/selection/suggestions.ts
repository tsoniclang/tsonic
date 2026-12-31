/** [lld]
 * Owns: Preferred spelling of each selected value before native escaping
 * Excludes: Storage decisions, identifier uniqueness and proof of last use
 * Preserve the source binding through transparent operations. A stored call prefers the authored destination, then an operation noun, the result type and finally the operation plus result. Derive an element from the collection name. For an unnamed home use the existing slot producer and its expression. An argument borrow linked at the call takes its name from the operand that consumes that slot. Only the result takes the name of the call. Never infer identity from a name.
 */
import { design } from "../../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { List } from "../../../platform/list.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { SlotId } from "../../../core/storage/slot.js";

export class Suggestion implements ImplicitlyCopyable {
    readonly stem: string;
    readonly firstSuffix: uint32;
    constructor(stem: string, firstSuffix: uint32) {
        design();
    }
    /** [lld] Keep distinct alternatives in order, ignoring absent or empty names. */
    static result(destination: string | null, noun: string | null, type: string | null, fallback: string): Suggestion {
        design();
    }
    /** [lld] Number of nonempty candidates for the writer to try before numbering. */
    count(): uint32 {
        design();
    }
    /** [lld] Exact source spelling for this choice, null for a generated name. */
    authored(position: uint32): string | null {
        design();
    }
    /** [lld] For a generated choice split identifier boundaries into words, retaining non-ASCII scalars. An authored name remains one unmodified part. */
    words(position: uint32): List<string> {
        design();
    }
}

/** [lld] Read the operation and its already resolved operands, independent of native syntax. */
export function expressionName(program: Program, code: Verified, points: PointUses, id: ExpressionRef): Suggestion {
    design();
}

/** [lld] Use value for the implicit predicate input. A loop holding a Sequence or AsyncSequence prefers sequence. Other loop slots prefer index. Source identifies the producing operation when present or the body for its input roles. */
export function bindingName(
    program: Program,
    code: Verified,
    points: PointUses,
    slot: SlotId,
    source: OperationId | BodyId,
): Suggestion {
    design();
}
