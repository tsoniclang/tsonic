import type { TypedRows } from "../../typing/rows/body.js";
import { IdList } from "../../base/identity/list.js";
import { Call, EvaluationTarget, ValueTarget } from "../../core/operations/call.js";
import { Origin, roleAcknowledged, roleWritten } from "../../core/storage/origin.js";
import { CallableConstant } from "../../core/storage/constant.js";
import type { BodyId, ExternalId } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import { Run, type BodyPool } from "../../core/storage/run.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import {
    type DirectCall,
    type KnownBody,
    MadeBody,
    type TypedExpression,
    type ValueCall,
} from "../../typing/rows/expressions.js";
import { Selected } from "../../typing/rows/targets.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import { invocation, Invoked } from "../frame/invocation.js";
import type { Frame } from "../frame/frame.js";
import { resultOfExpression } from "../values/values.js";

export function argumentsOf(
    frame: mut<Frame>,
    count: uint32,
    values: mut<List<Taken | null>>,
): Run<Taken, BodyPool> | null {
    const first = rowCount(values) - count;
    let inputs = new IdList<Taken>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const value: Taken | null = rowAt(values, first + i);
        if (value !== null) {
            inputs.append(frame.builder.rows.taken.add(value));
        }
    }
    while (rowCount(values) > first) {
        popRow(values);
    }
    if (inputs.count() !== count) {
        return null;
    }
    return frame.builder.rows.pool.run(inputs);
}

// Only the symbolic body reads a required value this way. A closed body has the answer.
export function required(frame: mut<Frame>, row: TypedExpression, target: EvaluationTarget): Invoked {
    const result = resultOfExpression(frame, row.type, ownedPassing);
    // A pending read must still wait for its answer when there is no result to pass on.
    const read = result ?? frame.temporary(row.type);
    const site = invocation(
        frame,
        new Origin(row.node, roleWritten),
        new Call(read, target, new Run<Taken, BodyPool>(0, 0)),
        null,
    );
    return new Invoked(result, site.target, site.handoff, site.invoke, site.bounds);
}

// The last count values are this call's arguments, already evaluated in source order.
// A call past an input that never returns has no operation.
export function invoke(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    call: DirectCall,
    values: mut<List<Taken | null>>,
): Invoked {
    const run = argumentsOf(frame, call.count, values);
    if (run !== null) {
        return directed(frame, rows, row, call, run);
    }
    const target = frame.targets.call(call.target, call.quotes);
    return invocation(frame, new Origin(row.node, roleWritten), target, null);
}

export function directed(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    call: DirectCall,
    run: Run<Taken, BodyPool>,
): Invoked {
    const selected = call.target;
    const quotes = call.quotes;
    const observed = selected.observed;
    if (observed !== null) {
        for (let i: uint32 = 0; i < observed.count; i += 1) {
            const input = rowAt(rows.directInputs, observed.first + i);
            const taken = frame.builder.rows.pool.at(run, input.position);
            frame.builder.rows.supply(taken, input.binder, null);
        }
    }
    const mode = frame.targets.resultAccess(selected);
    const result = resultOfExpression(frame, row.type, mode);
    const target = frame.targets.call(selected, quotes);
    return invocation(
        frame,
        new Origin(row.node, call.acknowledged ? roleAcknowledged : roleWritten),
        new Call(result, target, run),
        null,
    );
}

function knownOf(frame: Frame, known: KnownBody | null): BodyId | ExternalId | EvaluationTarget | null {
    if (known === null) {
        return null;
    }
    if (is<MadeBody>(known)) {
        const made = frame.targets.required(known.node, true);
        if (is<EvaluationTarget>(made)) {
            return made;
        }
        return is<CallableConstant>(made) ? made.target : null;
    }
    if (!is<Selected>(known)) {
        return frame.knownClosure(known);
    }
    return frame.targets.target(known);
}

// The function lies below the arguments.
export function invokeValue(
    frame: mut<Frame>,
    row: TypedExpression,
    type: TypeId,
    call: ValueCall,
    values: mut<List<Taken | null>>,
): Invoked {
    const run = argumentsOf(frame, call.count, values);
    const callee = popRow(values);
    if (callee === null) {
        throw new Error("Missing callable value");
    }
    const mode = frame.targets.output(type);
    const result = run === null ? null : resultOfExpression(frame, row.type, mode);
    const target = new ValueTarget(callee, knownOf(frame, call.known), call.exclusive);
    return invocation(
        frame,
        new Origin(row.node, roleWritten),
        run === null ? target : new Call(result, target, run),
        null,
    );
}
