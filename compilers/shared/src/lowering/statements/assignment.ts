import {
    Test as DecisionPhase,
    Activate,
    ProofOnly,
    Complete as CompletePhase,
    Install as InstallPhase,
    Observe as ObservePhase,
    SelectPlace,
} from "../../core/bodies/structure.js";
import { type Child, OpenScalar } from "../../core/bodies/links.js";
import {
    StoreCondition,
    StoreOperand,
    StorePoints,
    Declare,
    Store as StoreValue,
    Update as UpdateValue,
    UpdatePoints,
} from "../../core/bodies/statements.js";
import { Interpolate, Read as BindingRead } from "../../core/bodies/expressions.js";

import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { Join } from "../../core/operations/build.js";
import { Arithmetic, OpenCompute } from "../../core/operations/compute.js";
import { Choose } from "../../core/operations/control.js";
import { Origin, roleCondition, roleImplicitCopy, roleWritten } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Copy, Write } from "../../core/operations/transfer.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { OpenOperation } from "../../types/builtins/open-numbers.js";
import { kindNever } from "../../types/domains/domains.js";
import { mutablePassing, ownedPassing, readPassing } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { BoundCalculation, DirectCall, type ExpressionId, Projection, Tested } from "../../typing/rows/expressions.js";
import { type Combine, Declaration, Extend, Settling, Store, Update } from "../../typing/rows/statements.js";
import { predicate } from "../values/conditions.js";
import { destinationRoot, expression, granted, supplied } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { partsOf } from "../calls/joining.js";
import { hold as reserve, pinParent, unpin } from "../places/pins.js";
import { named, projected, rootOf, through } from "../places/places.js";
import { test, widenInput, widenArm } from "../places/unions.js";
import { copied, deliverSlot, read, viewed } from "../places/transfers.js";
import { operand } from "../values/values.js";

function destination(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, cell: boolean): PlaceId | null {
    const computed = destinationRoot(frame, rows, id, mutablePassing);
    if (computed === null) {
        if (!frame.stopped()) {
            const origin = new Origin(rows.expressions.at(id).node, roleWritten);
            frame.endExpression(origin);
            frame.occurrences.interrupted(frame.builder, origin, frame.targets.primitive(kindNever));
        }
        return null;
    }
    if (!is<Id<Slot>>(computed)) {
        throw new Error("Constant assignment root");
    }
    return projected(frame, rows, id, computed, cell);
}

function closeStore(
    frame: mut<Frame>,
    origin: Origin,
    selected: Child,
    write: Write | null,
    previous: StoreOperand | null,
): void {
    const replace = frame.builder.point(new Activate());
    const input = frame.occurrences.child(replace);
    const install = frame.builder.point(new InstallPhase());
    if (write !== null) {
        frame.emitAt(origin, write, install);
    }
    frame.endExpression(origin);
    frame.occurrences.endStatement(
        frame.builder,
        new StoreValue<Child>(selected, input, new StorePoints(replace, install), null, previous),
    );
}

function selectedPlace(frame: mut<Frame>, place: PlaceId): Child {
    frame.builder.destination(place);
    return frame.occurrences.child(frame.builder.point(new SelectPlace()));
}

function retainedRead(frame: mut<Frame>, origin: Origin, slot: SlotId): void {
    const type = frame.builder.rows.slots.at(slot).type;
    frame.occurrences.expression(frame.builder, origin, type);
    const name = new BindingRead(frame.builder.binding(slot), frame.builder.acquisition(null));
    frame.occurrences.endExpression(frame.builder, name, ownedPassing, null);
}

function store(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Store): void {
    const destinationRow = rows.expressions.at(action.target);
    const target = destinationRow.meaning;
    const cell = rows.installations.lookup(action.target.position, 0) !== null;
    const place = destination(frame, rows, action.target, cell);
    if (place === null) {
        return;
    }
    const selected = selectedPlace(frame, place);
    const mode = cell && is<Projection>(target) ? target.rights.content : ownedPassing;
    const source = rows.expressions.at(action.value);
    const hold = pinParent(frame, rows, destinationRow.node, place, action.value);
    const input = granted(frame, rows, action.value, mode);
    const value = widenInput(frame, source, destinationRow.type, input);
    unpin(frame, destinationRow.node, hold);
    if (!frame.stopped()) {
        closeStore(frame, origin, selected, value === null ? null : new Write(place, value, action.view), null);
    }
}

// The place that was tested is the place that gets the value.
function settle(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Settling): void {
    const target = rows.expressions.at(action.store.target);
    const place = destination(frame, rows, action.store.target, false);
    if (place === null) {
        return;
    }
    const selected = selectedPlace(frame, place);
    const asked = rows.expressions.at(action.test).meaning;
    const old = frame.builder.point(new ObservePhase());
    let answer: Taken;
    if (is<Tested>(asked)) {
        answer = test(frame, rows.expressions.at(asked.subject), asked, place, old);
    } else {
        const previous = frame.temporary(target.type);
        frame.emitAt(new Origin(target.node, roleImplicitCopy), new Copy(previous, place), old);
        answer = previous;
    }
    const decided = predicate(frame, rows, action.test, answer);
    const point = frame.builder.point(new DecisionPhase());
    const condition = new StoreCondition(old, is<Tested>(asked), point, action.when);
    frame.arm();
    frame.beginExpression();
    const hold = pinParent(frame, rows, target.node, place, action.store.value);
    const input = granted(frame, rows, action.store.value, ownedPassing);
    if (frame.stopped()) {
        return;
    }
    const source = rows.expressions.at(action.store.value);
    const value = widenArm(frame, source, target.type, input);
    unpin(frame, target.node, hold);
    const replace = frame.builder.point(new Activate());
    const child = frame.occurrences.child(replace);
    const install = frame.builder.point(new InstallPhase());
    if (value !== null) {
        frame.emitAt(origin, new Write(place, value, action.store.view), install);
    }
    frame.endExpression(origin);
    const written = frame.end();
    frame.arm();
    const kept = frame.end();
    if (decided !== null) {
        frame.emitAt(
            new Origin(target.node, roleCondition),
            new Choose(decided, action.when ? written : kept, action.when ? kept : written),
            point,
        );
    }
    frame.endExpression(origin);
    const store = new StoreValue<Child>(selected, child, new StorePoints(replace, install), condition, null);
    frame.occurrences.endStatement(frame.builder, move(store));
}

function update(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Update): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const selected = selectedPlace(frame, place);
    const loan = read(frame, target.node, place, mutablePassing, new ProofOnly());
    const held = through(frame, loan);
    const operation = action.operation;
    if (is<OpenOperation>(operation)) {
        frame.occurrences.expression(frame.builder, origin, target.type);
    }
    const old = frame.builder.point(new ObservePhase());
    const previous = frame.temporary(target.type);
    frame.emitAt(new Origin(target.node, roleImplicitCopy), new Copy(previous, held), old);
    if (is<OpenOperation>(operation)) {
        retainedRead(frame, origin, previous);
    }
    const value = expression(frame, rows, action.value);
    if (frame.stopped()) {
        return;
    }
    const compute = frame.builder.point(new ObservePhase());
    const result = frame.temporary(target.type);
    if (value !== null) {
        const left = operand(frame, previous);
        const right = operand(frame, value);
        frame.emitAt(
            origin,
            is<OpenOperation>(operation)
                ? new OpenCompute(result, operation, left, right, action.fails)
                : new Arithmetic(result, operation, left, right, action.fails),
            compute,
        );
    }
    if (is<OpenOperation>(operation)) {
        const left = frame.occurrences.child(old);
        const right = frame.occurrences.child(compute);
        frame.occurrences.endExpression(frame.builder, new OpenScalar(operation, left, right), ownedPassing, null);
        const operand = new StoreOperand(old, frame.builder.binding(previous));
        closeStore(frame, origin, selected, value === null ? null : new Write(held, result, null), operand);
        return;
    }
    const right = frame.occurrences.child(compute);
    const replace = frame.builder.point(new Activate());
    const install = frame.builder.point(new InstallPhase());
    if (value !== null) {
        frame.emitAt(origin, new Write(held, result, null), install);
    }
    frame.endExpression(origin);
    const points = new UpdatePoints(compute, replace, install, frame.builder.binding(previous));
    const update = new UpdateValue<Child>(selected, old, right, operation, points);
    frame.occurrences.endStatement(frame.builder, move(update));
}

// The old text and all parts of the new one are joined at once.
function extend(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Extend): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const selected = selectedPlace(frame, place);
    const loan = read(frame, target.node, place, mutablePassing, new ProofOnly());
    const held = through(frame, loan);
    frame.occurrences.expression(frame.builder, origin, target.type);
    let inputs = new IdList<Taken>();
    const previous = copied(frame, target.node, held);
    const operand = new StoreOperand(previous.at, frame.builder.binding(previous.slot));
    retainedRead(frame, origin, previous.slot);
    inputs.append(frame.builder.rows.taken.add(previous.slot));
    const parts = partsOf(rows, action.value);
    for (let position: uint32 = 0; position < parts.count(); position += 1) {
        const value = expression(frame, rows, parts.at(position));
        if (value === null) {
            if (!frame.stopped()) {
                frame.occurrences.stopExpression(frame.builder, ownedPassing);
                closeStore(frame, origin, selected, null, operand);
            }
            return;
        }
        inputs.append(frame.builder.rows.taken.add(value));
    }
    const result = frame.temporary(target.type);
    const all = frame.builder.rows.pool.run(inputs);
    const complete = frame.builder.point(new CompletePhase());
    frame.emitAt(origin, new Join(result, all), complete);
    const values = frame.occurrences.children(parts.count() + 1, complete);
    frame.occurrences.endExpression(frame.builder, new Interpolate<Child>(move(values)), ownedPassing, null);
    closeStore(frame, origin, selected, new Write(held, result, null), operand);
}

// The old value is held from its reading until the result is installed.
function combine(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Combine): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const selected = selectedPlace(frame, place);
    const result = rows.expressions.at(action.call);
    const call = result.meaning;
    if (!is<DirectCall | BoundCalculation>(call)) {
        throw new Error("Expected the call of an operator");
    }
    const loan = read(frame, target.node, place, mutablePassing, new ProofOnly());
    const held = through(frame, loan);
    const mode = is<DirectCall>(call) ? frame.targets.access(call.target, 0) : readPassing;
    const copies = is<DirectCall>(call) && rows.copies(rows.argument(call.first, 0));
    const access = copies ? ownedPassing : mode;
    const stored = frame.builder.rows.places.at(held).type;
    const previous = viewed(frame, target.node, held, access, stored);
    const lent = deliverSlot(frame, target.node, previous.slot, mode, new ProofOnly());
    const operand = new StoreOperand(previous.at, frame.builder.binding(lent));
    const input = supplied(frame, rows, action.call, lent);
    const value = widenInput(frame, result, target.type, input);
    if (!frame.stopped()) {
        closeStore(frame, origin, selected, value === null ? null : new Write(held, value, null), operand);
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
            const binding = frame.builder.binding(frame.slot(action.local));
            const complete = frame.builder.point(new CompletePhase());
            frame.occurrences.endStatement(frame.builder, new Declare<Child>(binding, null, complete));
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
        const base = action.reserved;
        let pin: SlotId | null = null;
        if (base !== null) {
            const root = named(frame, rows, rootOf(frame, rows, base));
            if (root === null) {
                throw new Error("Expected a stable assignment receiver");
            }
            const place = projected(frame, rows, base, root, false);
            pin = reserve(frame, rows.expressions.at(base).node, place);
        }
        const input = granted(frame, rows, initial, local.content);
        const value = widenInput(frame, source, local.type, input);
        unpin(frame, node, pin);
        if (frame.stopped()) {
            return;
        }
        const slot = frame.slot(action.local);
        const complete = frame.builder.point(new InstallPhase());
        if (value !== null) {
            const place = frame.builder.place(slot);
            frame.emitAt(origin, new Write(place, value, null), complete);
        }
        const child = frame.occurrences.child(complete);
        const binding = frame.builder.binding(slot);
        frame.endExpression(origin);
        frame.occurrences.endStatement(frame.builder, new Declare<Child>(binding, child, complete));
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
}
