/** [lld]
 * Owns: Tests, conditional results and short circuit blocks
 * Excludes: Choosing a type
 */

import { design } from "../../design.js";
import type { Block } from "../../core/storage/block.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Choice, type ExpressionId, ShortCircuit, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function predicate(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, value: Taken | null): Operand | null {
    design();
}

export class Fork implements ImplicitlyCopyable {
    readonly test: Operand;
    readonly slot: SlotId | null;
    readonly mode: PassingMode;
    readonly yes: ExpressionId | null;
    readonly no: ExpressionId | null;

    constructor(
        test: Operand,
        slot: SlotId | null,
        yes: ExpressionId | null,
        no: ExpressionId | null,
        mode: PassingMode,
    ) {
        design();
    }

    static begin(
        frame: mut<Frame>,
        row: TypedExpression,
        source: Choice | ShortCircuit,
        test: Operand,
        mode: PassingMode,
    ): Fork {
        design();
    }

    arm(frame: mut<Frame>, row: TypedExpression, value: Taken | null): Block {
        design();
    }

    finish(frame: mut<Frame>, row: TypedExpression, yes: Block, no: Block): SlotId | null {
        design();
    }
}
