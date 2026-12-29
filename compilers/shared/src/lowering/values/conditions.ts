import { Id } from "../../base/identity/id.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Point } from "../../core/bodies/structure.js";
import type { Block } from "../../core/storage/block.js";
import { Choose } from "../../core/operations/control.js";
import { Origin, roleCondition, roleResult } from "../../core/storage/origin.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import { truth } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Choice, type ExpressionId, ShortCircuit, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { constant, install, operand, resultOfExpression } from "./values.js";

// Lower the expression before asking for a proved result. Even a known test may have effects.
export function predicate(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, value: Taken | null): Operand | null {
    if (value === null) {
        return null;
    }
    if (is<Id<Constant>>(value)) {
        return value;
    }
    const known = rows.known.test(rows.expressions, id);
    if (known === null) {
        return operand(frame, value);
    }
    return constant(frame, rows.expressions.at(id).type, truth(known));
}

export class Tested implements ImplicitlyCopyable {
    readonly test: Operand;
    readonly decision: Point;

    constructor(test: Operand, decision: Point) {
        this.test = test;
        this.decision = decision;
    }
}

export class ArmResult implements ImplicitlyCopyable {
    readonly block: Block;
    readonly install: Point | null;

    constructor(block: Block, install: Point | null) {
        this.block = block;
        this.install = install;
    }
}

export class Fork implements ImplicitlyCopyable {
    readonly test: Operand;
    readonly decision: Point;
    readonly slot: SlotId | null;
    readonly mode: PassingMode;
    readonly yes: ExpressionId | null;
    readonly no: ExpressionId | null;

    constructor(
        condition: Tested,
        slot: SlotId | null,
        yes: ExpressionId | null,
        no: ExpressionId | null,
        mode: PassingMode,
    ) {
        this.mode = mode;
        this.test = condition.test;
        this.decision = condition.decision;
        this.slot = slot;
        this.yes = yes;
        this.no = no;
    }

    static begin(
        frame: mut<Frame>,
        row: TypedExpression,
        source: Choice | ShortCircuit,
        condition: Tested,
        mode: PassingMode,
    ): Fork {
        const result = resultOfExpression(frame, row.type, mode);
        if (is<Choice>(source)) {
            return new Fork(condition, result, source.yes, source.no, mode);
        }
        if (source.decisive) {
            return new Fork(condition, result, null, source.right, mode);
        }
        return new Fork(condition, result, source.right, null, mode);
    }

    arm(frame: mut<Frame>, row: TypedExpression, value: Taken | null): ArmResult {
        const point = install(frame, new Origin(row.node, roleResult), this.slot, value);
        return new ArmResult(frame.end(), point);
    }

    finish(frame: mut<Frame>, row: TypedExpression, yes: Block, no: Block): SlotId | null {
        frame.emitAt(new Origin(row.node, roleCondition), new Choose(this.test, yes, no), this.decision);
        return this.slot;
    }
}
