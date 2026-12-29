import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { is, move, type mut, type uint32 } from "@platform/core";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Reference } from "../../tree/expression.js";
import { intrinsicOptional, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { operatorIsNot } from "../../tree/operator.js";
import { Assign, Handler, jumpBreak, Protect, Raise, type Statement, Variable } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import type { Scopes } from "../control/scope.js";
import { binary, type ExpressionId, integer, method0, reference, take } from "../frame/expression.js";
import type { Guard } from "../control/finalizer.js";
import type { Frame } from "../frame/frame.js";
import { typeOf1 } from "../types/typing.js";

// A variable of a finalizer before the `try`, or the field of the frame that stands for it.
function begin(frame: mut<Frame>, place: ExpressionId, type: Id<Type>, value: ExpressionId): void {
    const row = frame.link.tree.expressions.at(place);
    if (is<Reference>(row)) {
        frame.statement(new Variable(row.binding, type, value));
    } else {
        frame.statement(new Assign(place, value));
    }
}

// way = 0; error = None
export function waiting(frame: mut<Frame>, guard: Guard, numbered: boolean): void {
    const way = guard.way;
    const error = guard.error;
    const field = way !== null && !is<Reference>(frame.link.tree.expressions.at(way));
    if (way !== null && (numbered || field)) {
        const type = frame.link.plain(intrinsicUInt32);
        const none = integer(frame.link.tree, 0);
        begin(frame, way, type, none);
    }
    if (error === null) {
        return;
    }
    const failed = frame.link.runtimeType(runtimeFailure);
    const type = typeOf1(frame.link, intrinsicOptional, failed);
    const nothing = frame.link.tree.expressions.add(absent);
    begin(frame, error, type, nothing);
}

export function resumeError(frame: mut<Frame>, scopes: mut<Scopes>, guard: Guard): void {
    const error = guard.error;
    if (error === null) {
        return;
    }
    frame.enter();
    scopes.failed(frame, guard);
    const kept = method0(frame.link.tree, error, "take");
    frame.statement(new Raise(kept));
    const inside = frame.leave();
    const none = frame.link.tree.expressions.add(absent);
    const failed = binary(frame.link.tree, operatorIsNot, error, none);
    frame.when(failed, inside);
}

// The body of a `try` with a finalizer: an error is kept, and a way out ends the single round around it.
export function guardedBody(
    frame: mut<Frame>,
    guard: Guard,
    body: IdList<Statement>,
    left: boolean,
    completes: boolean,
): IdList<Statement> {
    let result = new IdList<Statement>();
    if (guard.kinds === 0) {
        for (let position: uint32 = 0; position < body.count(); position += 1) {
            result.append(body.at(position));
        }
    } else {
        const failure = frame.link.tree.bindings.add(new Binding("failure"));
        const error = guard.error;
        let kept = new IdList<Statement>();
        if (error !== null) {
            const caught = reference(frame.link.tree, failure);
            const value = take(frame.link.tree, caught);
            kept.append(frame.link.tree.addStatement(new Assign(error, value)));
        }
        const inside = frame.link.tree.block(body);
        const handler = new Handler(failure, frame.link.tree.block(kept));
        result.append(frame.link.tree.addStatement(new Protect(inside, handler, null)));
    }
    if (left && (completes || guard.kinds !== 0)) {
        result.append(frame.link.tree.addStatement(jumpBreak));
    }
    return move(result);
}
