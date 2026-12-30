/** [lld]
 * Substitute the source and destination of a conversion independently. A written operand
 * uses its relocated literal type. Use the ordinary conversion to decide the remaining fault.
 * Owns: Recover numeric results of closed scalar operations and prove absence of faults
 * Excludes: Evaluating user functions or mutable reads
 * Narrow an answer to a scalar before inspecting bits. Text contributes neither an index nor
 * arithmetic evidence. An extent uses the already verified uint32 domain.
 */

import { design } from "../design.js";
import type { Arena } from "../base/identity/arena.js";
import type { BodyRows } from "../core/bodies/body.js";
import type { ClosureBuild } from "../core/operations/build.js";
import { type Call } from "../core/operations/call.js";
import { Arithmetic, Compare, Convert, type OpenCompute, Unary } from "../core/operations/compute.js";
import { type Constant } from "../core/storage/constant.js";
import { type Operand } from "../core/storage/place.js";
import { Copy, Write } from "../core/operations/transfer.js";
import type { NumericBits } from "../platform/bits.js";
import { type mut, type uint32 } from "../platform/core.js";
import type { IntegerOverflow } from "../types/domains/arithmetic.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeId } from "../types/rows/type-rows.js";
import type { Relocation } from "./relocate.js";

export class InvalidShift {
    readonly width: uint32;
    readonly count: uint32;

    constructor(width: uint32, count: uint32) {
        design();
    }
}

export function closed(types: Types, map: Relocation, op: OpenCompute): Arithmetic | Unary | Compare | Convert {
    design();
}

export function length(types: Types, type: TypeId): uint32 | null {
    design();
}

export class Numbers {
    constructor(constants: Arena<Constant>, rows: BodyRows) {
        design();
    }

    value(types: Types, map: Relocation, input: Operand): NumericBits | null {
        design();
    }

    called(this: mut<Numbers>, map: Relocation, call: Call): void {
        design();
    }

    enclosed(types: Types, map: mut<Relocation>, op: ClosureBuild): void {
        design();
    }

    input(types: Types, map: Relocation, call: Call, position: uint32): NumericBits | null {
        design();
    }

    extent(types: Types, map: Relocation, call: Call): uint32 | null {
        design();
    }

    least(types: Types, map: Relocation, call: Call, position: uint32): boolean {
        design();
    }

    transferred(this: mut<Numbers>, types: Types, map: Relocation, op: Copy | Write): void {
        design();
    }

    /** [lld]
     * Apply the closed policy to constant operands, including substituted arguments.
     * Propagate IntegerOverflow at this operation without recording truncated bits.
     * A bad shift keeps its own diagnostic. Never assume a value for a mutable read.
     */
    pair(
        this: mut<Numbers>,
        types: Types,
        map: mut<Relocation>,
        op: Arithmetic,
        position: uint32,
    ): InvalidShift | IntegerOverflow | null {
        design();
    }

    /** [lld] Apply the same constant check to closed negation. Conversions keep their own policy. */
    single(
        this: mut<Numbers>,
        types: Types,
        map: mut<Relocation>,
        op: Convert | Unary,
        position: uint32,
    ): IntegerOverflow | null {
        design();
    }
}
