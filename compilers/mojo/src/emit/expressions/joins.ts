import type { ExpressionRef } from "@core/bodies/structure";
import { type mut, Error } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import { kindNever, kindVoid } from "@types/domains/domains";
import type { PassingMode } from "@types/rows/type-rows";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Assign, Evaluate, Variable } from "../../tree/statement.js";
import { heldAs, holding, type Frame } from "../frame/frame.js";
import { method0, reference, take, type ExpressionId } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";
import { contentType } from "../types/typing.js";
import { typedInput } from "../values/union.js";
import { deliveredType, readInput } from "./places.js";

// A choice between a place that can change and one that is only read is only read.
export function joinAccess(yes: Use, no: Use): PassingMode {
    return yes.mode.mutable() ? no.mode : yes.mode;
}

export function joinPlace(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    access: PassingMode,
): ExpressionId | null {
    const type = reading.body.expression(id).type;
    const kind = frame.link.program.types.kind(type);
    if (kind.same(kindVoid) || kind.same(kindNever)) {
        return null;
    }
    const form = contentType(frame.link, type, access);
    const name = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(name, form, null));
    return reference(frame.link.tree, name);
}
export class Join {
    readonly target: ExpressionId | null;
    readonly expression: ExpressionRef;
    readonly access: PassingMode;
    constructor(target: ExpressionId | null, expression: ExpressionRef, access: PassingMode) {
        this.target = target;
        this.expression = expression;
        this.access = access;
    }
}

// The arm without a value. Mojo asks for the end of the empty optional.
export function afterEmpty(frame: mut<Frame>, value: ExpressionId, body: Block): Block {
    frame.begin();
    const owner = take(frame.link.tree, value);
    const end = method0(frame.link.tree, owner, "deinit_assert_empty");
    frame.statement(new Evaluate(end, true));
    frame.include(body);
    return frame.end();
}

// The value of one arm goes into the variable of the choice, in the type and the form of the whole expression.
export function joined(reading: Reading, frame: mut<Frame>, join: Join, use: Use, value: ExpressionId): void {
    const target = join.target;
    if (target === null) {
        throw new Error("A choice without a result");
    }
    const result = reading.body.expression(join.expression).type;
    const mode = heldAs(frame.link, result, join.access);
    const source = deliveredType(reading, use);
    const loan = !join.access.owned() && !join.access.mutable();
    const operand = loan ? readInput(reading, frame, use, value) : value;
    const given = typedInput(frame, source, result, join.access.owned(), operand);
    const selected = holding(frame.link, given, mode);
    frame.statement(new Assign(target, selected));
}
