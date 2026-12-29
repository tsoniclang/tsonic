import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { Join } from "../../core/operations/build.js";
import { Arithmetic, OpenCompute } from "../../core/operations/compute.js";
import { Choose } from "../../core/operations/control.js";
import { Origin, roleCondition, roleWritten } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { Slot } from "../../core/storage/slot.js";
import { Write } from "../../core/operations/transfer.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { OpenOperation } from "../../types/builtins/open-numbers.js";
import { mutablePassing, ownedPassing, readPassing } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { BoundCalculation, DirectCall, type ExpressionId, Projection, Tested } from "../../typing/rows/expressions.js";
import { type Combine, Declaration, Extend, Settling, Store, Update } from "../../typing/rows/statements.js";
import { predicate } from "../values/conditions.js";
import { destinationRoot, expression, granted, supplied } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { partsOf } from "../calls/joining.js";
import { pinParent, unpin } from "../places/pins.js";
import { projected, through } from "../places/places.js";
import { test, widen } from "../places/unions.js";
import { deliverSlot, read } from "../places/transfers.js";
import { operand } from "../values/values.js";

function destination(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, cell: boolean): PlaceId | null {
    const computed = destinationRoot(frame, rows, id);
    if (computed === null) {
        return null;
    }
    if (!is<Id<Slot>>(computed)) {
        throw new Error("Constant assignment root");
    }
    return projected(frame, rows, id, computed, cell);
}

function store(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Store): void {
    if (rows.refused.lookup(action.target.position, 0) !== null) {
        return;
    }
    const destinationRow = rows.expressions.at(action.target);
    const target = destinationRow.meaning;
    const cell = rows.installations.lookup(action.target.position, 0) !== null;
    const place = destination(frame, rows, action.target, cell);
    if (place === null) {
        return;
    }
    const mode = cell && is<Projection>(target) ? target.rights.content : ownedPassing;
    const source = rows.expressions.at(action.value);
    const hold = pinParent(frame, rows, destinationRow.node, place, action.value);
    const input = granted(frame, rows, action.value, mode);
    const value = widen(frame, source, source.type, destinationRow.type, input);
    unpin(frame, destinationRow.node, hold);
    if (value !== null) {
        frame.emit(origin, new Write(place, value, action.view));
    }
}

// The place that was tested is the place that gets the value.
function settle(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Settling): void {
    const target = rows.expressions.at(action.store.target);
    const place = destination(frame, rows, action.store.target, false);
    if (place === null) {
        return;
    }
    const asked = rows.expressions.at(action.test).meaning;
    const answer = is<Tested>(asked)
        ? test(frame, rows.expressions.at(asked.subject), asked, place)
        : read(frame, target.node, place, ownedPassing);
    const decided = predicate(frame, rows, action.test, answer);
    frame.arm();
    const hold = pinParent(frame, rows, target.node, place, action.store.value);
    const input = granted(frame, rows, action.store.value, ownedPassing);
    if (frame.stopped()) {
        return;
    }
    const source = rows.expressions.at(action.store.value);
    const value = widen(frame, source, source.type, target.type, input);
    unpin(frame, target.node, hold);
    if (value !== null) {
        frame.emit(origin, new Write(place, value, action.store.view));
    }
    const written = frame.end();
    frame.arm();
    const kept = frame.end();
    if (decided !== null) {
        frame.emit(
            new Origin(target.node, roleCondition),
            new Choose(decided, action.when ? written : kept, action.when ? kept : written),
        );
    }
}

function update(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Update): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const loan = read(frame, target.node, place, mutablePassing);
    const held = through(frame, loan);
    const previous = read(frame, target.node, held, ownedPassing);
    const value = expression(frame, rows, action.value);
    if (value === null) {
        return;
    }
    const left = operand(frame, previous);
    const right = operand(frame, value);
    const result = frame.temporary(target.type);
    const operation = action.operation;
    frame.emit(
        origin,
        is<OpenOperation>(operation)
            ? new OpenCompute(result, operation, left, right, action.fails)
            : new Arithmetic(result, operation, left, right, action.fails),
    );
    frame.emit(origin, new Write(held, result, null));
}

// The old text and all parts of the new one are joined at once.
function extend(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Extend): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const loan = read(frame, target.node, place, mutablePassing);
    const held = through(frame, loan);
    let inputs = new IdList<Taken>();
    const previous = read(frame, target.node, held, ownedPassing);
    inputs.append(frame.builder.rows.taken.add(previous));
    const parts = partsOf(rows, action.value);
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const value = expression(frame, rows, parts.at(position));
        if (value === null) {
            return;
        }
        inputs.append(frame.builder.rows.taken.add(value));
    }
    const result = frame.temporary(target.type);
    const all = frame.builder.rows.pool.run(inputs);
    frame.emit(origin, new Join(result, all));
    frame.emit(origin, new Write(held, result, null));
}

// The old value is held from its reading until the result is installed.
function combine(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Combine): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const result = rows.expressions.at(action.call);
    const call = result.meaning;
    if (!is<DirectCall | BoundCalculation>(call)) {
        throw new Error("Expected the call of an operator");
    }
    const loan = read(frame, target.node, place, mutablePassing);
    const held = through(frame, loan);
    const mode = is<DirectCall>(call) ? frame.targets.access(call.target, 0) : readPassing;
    const copied = is<DirectCall>(call) && rows.copies(rows.argument(call.first, 0));
    const previous = read(frame, target.node, held, copied ? ownedPassing : mode);
    const lent = deliverSlot(frame, target.node, previous, mode);
    const input = supplied(frame, rows, action.call, lent);
    const value = widen(frame, result, result.type, target.type, input);
    if (value !== null) {
        frame.emit(origin, new Write(held, value, null));
    }
}

export function assign(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Declaration | Store | Settling | Update | Extend | Combine,
): void {
    const origin = new Origin(node, roleWritten);
    if (is<Declaration>(action)) {
        frame.declare(action.local, rows.locals.at(action.local));
        if (action.initializer === null) {
            return;
        }
    }
    frame.beginExpression();
    if (is<Declaration>(action)) {
        const initial = action.initializer;
        if (initial === null) {
            throw new Error("Missing initializer");
        }
        const local = rows.locals.at(action.local);
        const source = rows.expressions.at(initial);
        const input = granted(frame, rows, initial, local.content);
        const value = widen(frame, source, source.type, local.type, input);
        if (value !== null) {
            const slot = frame.slot(action.local);
            const place = frame.builder.place(slot);
            frame.emit(origin, new Write(place, value, null));
        }
    } else if (is<Store>(action)) {
        store(frame, rows, origin, action);
    } else if (is<Settling>(action)) {
        settle(frame, rows, origin, action);
    } else if (is<Update>(action)) {
        update(frame, rows, origin, action);
    } else if (is<Extend>(action)) {
        extend(frame, rows, origin, action);
    } else {
        combine(frame, rows, origin, action);
    }
    if (!frame.stopped()) {
        frame.endExpression(origin);
    }
}
