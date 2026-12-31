import type { Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { Error, is } from "@platform/core";
import { kindSlice } from "@types/domains/domains";
import { Address, Builtin, type Expression, IfValue, TailValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { Parameter } from "../../tree/type.js";
import { Forms, valueType } from "../types/typing.js";
import { type TypeId, readPassing } from "@types/rows/type-rows";
import { readAddress } from "../expressions/places.js";
import { ArmSource } from "./arm.js";
import { convertUnion, storedView } from "./union.js";
import { optionalPayload } from "@program/types/type-contents";
import { readPath } from "../../layout/view.js";
import { concat } from "../../platform/format.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { Lend, type Use } from "@program/targets/control/events";
import type { Cast, Coalesce, Conditional } from "@core/bodies/expressions";
import { arrives } from "../expressions/construction.js";

// One arm can lend its value while the other owns it. Then the owner is saved before the choice and is lent as well.
export function lendArms(frame: mut<Frame>, node: Conditional<Use>): void {
    const first = is<Lend>(node.yes.access);
    if (first !== is<Lend>(node.no.access)) {
        const owner = first ? node.no.save : node.yes.save;
        const mode = first ? node.yes.mode : node.no.mode;
        if (owner !== null && mode.read()) {
            frame.lendArm(owner);
        }
    }
}

function namedArm(frame: mut<Frame>, page: Source, type: TypeId, value: ExpressionId, optional: boolean): ExpressionId {
    const name = frame.fresh();
    const whole = valueType(frame.tree, new Forms(page.program, page.layout), type);
    if (whole === null) {
        throw new Error("Missing Rust type for a lent arm");
    }
    frame.reserve(new Parameter(name, whole));
    frame.begin();
    frame.statement(new Assign(name, value));
    const block = frame.end();
    const stored = frame.tree.read(name);
    const loan = optional
        ? convertUnion(frame, page, new ArmSource(type, stored, false, false), type, true)
        : frame.expression(new Address(stored, false, true));
    return frame.expression(new TailValue(block, loan));
}

function lentArm(frame: mut<Frame>, page: Source, type: TypeId, value: ExpressionId): ExpressionId {
    return namedArm(frame, page, type, value, false);
}

// The present arm of a lent union gives a loan, so the fallback that owns its value lends it as well.
export function lentFallback(
    frame: mut<Frame>,
    page: Source,
    consumer: Use,
    node: Coalesce<Use>,
    value: ExpressionId,
): ExpressionId {
    const source = page.body.expression(node.left.expression).type;
    const target = page.body.expression(consumer.expression).type;
    if (source.same(target) && consumer.mode.read() && arrives(page, node.fallback)) {
        // The arm has already widened its own operand to the result type.
        return node.fallback.mode.read() ? value : namedArm(frame, page, target, value, true);
    }
    const type = optionalPayload(page.program, source);
    if (
        type === null ||
        !consumer.mode.read() ||
        !storedView(page, node.left) ||
        !page.layout.pointer(type, readPassing) ||
        frame.tree.isReference(value) ||
        !arrives(page, node.fallback)
    ) {
        return value;
    }
    const fallback = page.body.expression(node.fallback.expression).type;
    if (optionalPayload(page.program, fallback) === null) {
        return lentArm(frame, page, type, value);
    }
    // The fallback can be null too. A stored loan already has the form of the present arm.
    return storedView(page, node.fallback) ? value : namedArm(frame, page, fallback, value, true);
}

function armReference(frame: Frame, page: Source, use: Use, value: ExpressionId): boolean {
    return (
        frame.tree.isReference(value) ||
        (use.mode.read() &&
            page.layout.pointer(page.body.expression(use.expression).type, use.mode) &&
            readAddress(frame, page, use, value))
    );
}

// Both arms have one form: a loan as soon as one of them is a loan.
export function sameForm(
    frame: mut<Frame>,
    page: Source,
    node: Conditional<Use>,
    type: TypeId,
    arms: IfValue,
): ExpressionId {
    const first = arms.yes;
    if (first === null) {
        throw new Error("Missing first arm of a choice");
    }
    const lent = armReference(frame, page, node.yes, first);
    if (lent === armReference(frame, page, node.no, arms.no) || !arrives(page, node.yes) || !arrives(page, node.no)) {
        return frame.expression(arms);
    }
    const yes = lent ? first : lentArm(frame, page, type, first);
    const no = lent ? lentArm(frame, page, type, arms.no) : arms.no;
    return frame.expression(new IfValue(arms.test, yes, no));
}

export function view(frame: mut<Frame>, page: Source, row: Cast<Use>, value: ExpressionId): ExpressionId {
    const key = row.delivery;
    if (key === null) {
        throw new Error("Missing Rust interface delivery");
    }
    const delivery = page.program.delivery(key);
    const slice = page.program.types.kind(delivery.concrete).same(kindSlice);
    if (!row.value.mode.owned() && !page.layout.sliced(delivery.seen)) {
        return frame.tree.isReference(value) ? value : frame.expression(new Address(value, false, true));
    }
    const path = row.value.mode.owned() ? "Box::new" : concat(readPath(delivery.seen), slice ? "::Slice" : "::Object");
    let values = new IdList<Expression>();
    values.append(value);
    const call = new Builtin(path, frame.tree.expressions.run(values), false);
    return frame.expression(call);
}
