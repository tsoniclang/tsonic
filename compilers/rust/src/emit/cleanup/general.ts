import { IdList } from "@base/identity/list";
import { BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import type { borrow, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { EndValue, Guarded, Install, StepRef } from "@program/targets/control/cleanup";
import type { Work } from "@program/targets/control/cleanup";
import { Prepared } from "./input.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import {
    Address,
    Builtin,
    Element,
    Extract,
    Load,
    Field as Member,
    Part,
    Payload,
    Variable,
} from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

// Rust cannot move out of a place that a reference reaches. The end of
// the whole old value there takes what an exchange with the new value gives.
// An old value without an end of its own is replaced by an ordinary store.
export function displaced(frame: Frame, page: Source, end: EndValue, input: Prepared): boolean {
    const ends = page.layout.ends(end.type) || page.layout.releasing.throws(end.type);
    return ends && !input.installed && rowCount(end.value.path) === input.depth && reached(frame.tree, input.place);
}

function reached(tree: Tree, place: ExpressionId): boolean {
    const row = tree.expressionAt(place);
    if (is<Member>(row)) {
        return tree.isReference(row.object) || reached(tree, row.object);
    }
    if (is<Variable>(row)) {
        // A captured name is a field of the environment that the call lends.
        return tree.bindings.at(row.name).capture !== null;
    }
    return is<Element | Part | Load | Payload | Extract>(row);
}

// Whether this side of a choice ends a separate field of the receiver.
export function endsPart(page: Source, receiver: BindingRef, from: StepRef | null, stop: StepRef | null): boolean {
    let next = from;
    while (next !== null) {
        if (stop !== null && stop.position === next.position && stop.plan.position === next.plan.position) {
            return false;
        }
        const step = rowAt(rowAt(page.cleanup.generals, next.plan.position).steps, next.position);
        if (is<Guarded>(step)) {
            return false;
        }
        const work: borrow<Work> = step.work;
        if (is<EndValue>(work)) {
            const root = work.value.root;
            if (is<BindingRef>(root) && root.position === receiver.position && rowCount(work.value.path) !== 0) {
                return true;
            }
        }
        next = step.success;
    }
    return false;
}

// Whether the installation follows before the join of the enclosing choice.
export function installs(page: Source, from: StepRef | null, stop: StepRef | null): boolean {
    let next = from;
    while (next !== null) {
        if (stop !== null && stop.position === next.position && stop.plan.position === next.plan.position) {
            return false;
        }
        const step = rowAt(rowAt(page.cleanup.generals, next.plan.position).steps, next.position);
        if (is<Guarded>(step)) {
            return false;
        }
        if (is<Install>(step.work)) {
            return true;
        }
        next = step.success;
    }
    return false;
}

export function exchange(frame: mut<Frame>, input: Prepared): ExpressionId {
    let args = new IdList<Expression>();
    args.append(frame.expression(new Address(input.place, true, true)));
    args.append(input.value);
    const inputs = frame.tree.expressions.run(args);
    return frame.expression(new Builtin("std::mem::replace", inputs, false));
}
