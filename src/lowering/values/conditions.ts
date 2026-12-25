import type { Block } from "../../core/storage/block.js";
import { Choose } from "../../core/operations/control.js";
import { Origin, roleCondition, roleResult } from "../../core/storage/origin.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { ownedPassing, type PassingMode } from "../../types/rows/type-rows.js";
import { truth } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Choice, type ExpressionId, ShortCircuit, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { constant, install, operand, resultOfExpression } from "./values.js";

// Lower the expression before asking for a proved result. Even a known test may have effects.
export function predicate(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, value: Taken | null): Operand | null {
    if (value === null) return null;
    const known = rows.known.test(rows.expressions, id);
    if (known === null) return operand(frame, value);
    return constant(frame, rows.expressions.at(id).type, truth(known));
}

export class Fork implements ImplicitlyCopyable {
    readonly test: Operand | null;
    readonly slot: SlotId | null;
    readonly mode: PassingMode;
    readonly yes: ExpressionId | null;
    readonly no: ExpressionId | null;

    constructor(test: Operand | null, slot: SlotId | null, yes: ExpressionId | null, no: ExpressionId | null,
        mode: PassingMode) {
        this.mode = mode;
        this.test = test;
        this.slot = slot;
        this.yes = yes;
        this.no = no;
    }

    static begin(frame: mut<Frame>, rows: TypedRows, row: TypedExpression, value: Taken | null,
        mode: PassingMode | null): Fork {
        const source = row.meaning;
        const access = is<Choice>(source) && mode !== null ? mode : ownedPassing;
        const scope = frame.scope();
        const result = access.owned() ? resultOfExpression(frame, row.type) : frame.builder.loan(row.type, access, scope);
        if (is<Choice>(source)) {
            const test = predicate(frame, rows, source.test, value);
            return new Fork(test, result, source.yes, source.no, access);
        }
        if (!is<ShortCircuit>(source)) throw new Error("Expected a conditional value");
        const test = predicate(frame, rows, source.left, value);
        if (source.decisive) return new Fork(test, result, null, source.right, access);
        return new Fork(test, result, source.right, null, access);
    }

    arm(frame: mut<Frame>, row: TypedExpression, value: Taken | null): Block {
        install(frame, new Origin(row.node, roleResult), this.slot, value);
        return frame.end();
    }

    finish(frame: mut<Frame>, row: TypedExpression, yes: Block, no: Block): SlotId | null {
        const test = this.test;
        if (test === null) return null;
        frame.emit(new Origin(row.node, roleCondition), new Choose(test, yes, no));
        return this.slot;
    }
}
