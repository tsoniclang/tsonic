import {
    Enter,
    Leave,
    type StatementRef,
    Activate,
    Complete as CompletePhase,
    Install as InstallPhase,
    Observe as ObservePhase,
    SelectPlace,
} from "../../core/bodies/structure.js";
import { type Child, OpenScalar } from "../../core/bodies/links.js";
import { Sequence, Branch, Declare, Store as StoreValue, Update as UpdateValue } from "../../core/bodies/statements.js";
import { Cast, Interpolate, Read as BindingRead, TypeTest } from "../../core/bodies/expressions.js";
import { appendRow, createList } from "../../platform/list.js";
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
import { mutablePassing, ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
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

function closeStore(
    frame: mut<Frame>,
    origin: Origin,
    selected: Child,
    place: PlaceId,
    value: Taken | null,
    view: TypeId | null,
): void {
    const replace = frame.builder.point(new Activate());
    const input = frame.occurrences.child(replace);
    const install = frame.builder.point(new InstallPhase());
    if (value !== null) {
        frame.emitAt(origin, new Write(place, value, view), install);
    }
    frame.endExpression(origin);
    frame.occurrences.endStatement(frame.builder, new StoreValue<Child>(selected, input, replace, install));
}

function selectedPlace(frame: mut<Frame>): Child {
    return frame.occurrences.child(frame.builder.point(new SelectPlace()));
}

function retainedRead(frame: mut<Frame>, origin: Origin, slot: SlotId): void {
    const type = frame.builder.rows.slots.at(slot).type;
    frame.occurrences.expression(frame.builder, origin, type);
    const name = new BindingRead(frame.builder.binding(slot));
    frame.occurrences.endExpression(frame.builder, name, ownedPassing, null);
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
    const selected = selectedPlace(frame);
    const mode = cell && is<Projection>(target) ? target.rights.content : ownedPassing;
    const source = rows.expressions.at(action.value);
    const hold = pinParent(frame, rows, destinationRow.node, place, action.value);
    const input = granted(frame, rows, action.value, mode);
    const value = widen(frame, source, source.type, destinationRow.type, input);
    unpin(frame, destinationRow.node, hold);
    if (!frame.stopped()) {
        closeStore(frame, origin, selected, place, value, action.view);
    }
}

// The place that was tested is the place that gets the value.
function settle(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Settling): void {
    const target = rows.expressions.at(action.store.target);
    const type = rows.expressions.at(action.test).type;
    frame.occurrences.expression(frame.builder, origin, type);
    const place = destination(frame, rows, action.store.target, false);
    if (place === null) {
        return;
    }
    const asked = rows.expressions.at(action.test).meaning;
    const answer = is<Tested>(asked)
        ? test(frame, rows.expressions.at(asked.subject), asked, place)
        : read(frame, target.node, place, ownedPassing);
    const decided = predicate(frame, rows, action.test, answer);
    const subject = frame.occurrences.child(frame.builder.point(new ObservePhase()));
    const point = frame.builder.decision();
    if (is<Tested>(asked)) {
        let types = createList<TypeId>();
        appendRow(types, asked.question.pattern);
        frame.occurrences.endExpression(frame.builder, new TypeTest<Child>(subject, move(types)), ownedPassing, point);
    } else {
        frame.occurrences.endExpression(frame.builder, new Cast<Child>(subject, null, null), ownedPassing, point);
    }
    const check = frame.occurrences.child(point);
    frame.arm();
    frame.occurrences.statement(frame.builder, origin);
    frame.beginExpression();
    const root = frame.builder.rows.places.at(place).root;
    if (!is<Id<Slot>>(root)) {
        throw new Error("A conditional store needs writable storage");
    }
    retainedRead(frame, origin, root);
    const selected = selectedPlace(frame);
    const hold = pinParent(frame, rows, target.node, place, action.store.value);
    const input = granted(frame, rows, action.store.value, ownedPassing);
    if (frame.stopped()) {
        return;
    }
    const source = rows.expressions.at(action.store.value);
    const value = widen(frame, source, source.type, target.type, input);
    unpin(frame, target.node, hold);
    closeStore(frame, origin, selected, place, value, action.store.view);
    const body = frame.occurrences.branch();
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
    if (action.when) {
        frame.occurrences.endStatement(frame.builder, new Branch<Child>(check, body, null));
    } else {
        frame.occurrences.statement(frame.builder, origin);
        const enter = frame.builder.point(new Enter());
        const scope = frame.builder.scopeRef(frame.scope());
        const leave = frame.builder.point(new Leave());
        frame.occurrences.endStatement(frame.builder, new Sequence(scope, createList<StatementRef>(), enter, leave));
        const empty = frame.occurrences.branch();
        frame.occurrences.endStatement(frame.builder, new Branch<Child>(check, empty, body));
    }
}

function update(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Update): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const selected = selectedPlace(frame);
    const loan = read(frame, target.node, place, mutablePassing);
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
        closeStore(frame, origin, selected, held, value === null ? null : result, null);
        return;
    }
    const right = frame.occurrences.child(compute);
    const replace = frame.builder.point(new Activate());
    const install = frame.builder.point(new InstallPhase());
    if (value !== null) {
        frame.emitAt(origin, new Write(held, result, null), install);
    }
    frame.endExpression(origin);
    const update = new UpdateValue<Child>(selected, old, right, operation, compute, replace, install);
    frame.occurrences.endStatement(frame.builder, move(update));
}

// The old text and all parts of the new one are joined at once.
function extend(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Extend): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const selected = selectedPlace(frame);
    const loan = read(frame, target.node, place, mutablePassing);
    const held = through(frame, loan);
    frame.occurrences.expression(frame.builder, origin, target.type);
    let inputs = new IdList<Taken>();
    const previous = read(frame, target.node, held, ownedPassing);
    retainedRead(frame, origin, previous);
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
    const complete = frame.builder.point(new CompletePhase());
    frame.emitAt(origin, new Join(result, all), complete);
    const values = frame.occurrences.children(parts.count() + 1, complete);
    frame.occurrences.endExpression(frame.builder, new Interpolate<Child>(move(values)), ownedPassing, null);
    closeStore(frame, origin, selected, held, result, null);
}

// The old value is held from its reading until the result is installed.
function combine(frame: mut<Frame>, rows: TypedRows, origin: Origin, action: Combine): void {
    const place = destination(frame, rows, action.target, false);
    if (place === null) {
        return;
    }
    const target = rows.expressions.at(action.target);
    const selected = selectedPlace(frame);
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
    if (!frame.stopped()) {
        closeStore(frame, origin, selected, held, value, null);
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
        const input = granted(frame, rows, initial, local.content);
        const value = widen(frame, source, source.type, local.type, input);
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
