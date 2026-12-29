import { Literal, Read } from "../../core/bodies/expressions.js";
import { kindUInt32 } from "../../types/domains/domains.js";
import { type BindingRef, Complete } from "../../core/bodies/structure.js";
import { Destructure, Part, PatternCheck } from "../../core/bodies/statements.js";
import type { Child } from "../../core/bodies/links.js";
import { appendRow, createList } from "../../platform/list.js";
import { Acquire as AcquirePhase, Check as CheckPhase } from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { below, Bound } from "../../core/operations/compute.js";
import { Origin, patternOrigin, roleWritten } from "../../core/storage/origin.js";
import { NamedElement, OtherElements, Unpack, UnpackList } from "../../core/operations/parts.js";
import type { Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { ExpressionId } from "../../typing/rows/expressions.js";
import { Local } from "../../typing/rows/locals.js";
import { type Expecting, Unpacking, type UnpackingList } from "../../typing/rows/statements.js";
import { extentOf, unsigned } from "../expressions/arrays.js";
import { granted } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { install, operand } from "../values/values.js";

// The value in a slot. Null if the path ends in the expression.
function value(frame: mut<Frame>, rows: TypedRows, origin: Origin, source: ExpressionId): SlotId | null {
    const given: Taken | null = granted(frame, rows, source, ownedPassing);
    if (given === null) {
        return null;
    }
    if (is<Id<Slot>>(given)) {
        return given;
    }
    const slot = frame.temporary(rows.expressions.at(source).type);
    install(frame, origin, slot, given);
    return slot;
}

function declare(frame: mut<Frame>, rows: TypedRows, first: uint32, count: uint32): void {
    for (let position: uint32 = 0; position < count; position += 1) {
        const id = new Id<Local>(first + position);
        frame.declare(id, rows.locals.at(id));
    }
}

function list(frame: mut<Frame>, rows: TypedRows, action: UnpackingList, source: SlotId): UnpackList {
    const parts = action.parts;
    let next = action.first;
    const count = action.counted ? frame.slot(new Id<Local>(next)) : null;
    if (action.counted) {
        next += 1;
    }
    let named = new IdList<NamedElement>();
    for (let position: uint32 = 0; position < parts.count; position += 1) {
        const slot = frame.slot(new Id<Local>(next));
        named.append(
            frame.builder.rows.elements.add(new NamedElement(rows.positions.at(parts.first + position), slot)),
        );
        next += 1;
    }
    const skipped = parts.skips ? frame.slot(new Id<Local>(next)) : null;
    if (parts.skips) {
        next += 1;
    }
    const tail = parts.rest ? frame.slot(new Id<Local>(next)) : null;
    const run = frame.builder.rows.pool.run(named);
    return new UnpackList(source, count, parts.width, run, new OtherElements(skipped, tail));
}

function record(frame: mut<Frame>, action: Unpacking, source: SlotId): Unpack {
    let slots = new IdList<Slot>();
    for (let position: uint32 = 0; position < action.count; position += 1) {
        slots.append(frame.slot(new Id<Local>(action.first + position)));
    }
    return new Unpack(source, frame.builder.rows.pool.run(slots));
}

// Gives the parts of a value to the locals without a name.
export function unpack(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Unpacking | UnpackingList): void {
    const origin = new Origin(node, roleWritten);
    declare(
        frame,
        rows,
        is<Unpacking>(action) ? action.first : action.first,
        is<Unpacking>(action) ? action.count : action.filled(),
    );
    frame.beginExpression();
    const source = value(frame, rows, origin, is<Unpacking>(action) ? action.source : action.source);
    if (frame.stopped()) {
        return;
    }
    const take = frame.builder.point(new AcquirePhase());
    const input = frame.occurrences.child(take);
    let count: BindingRef | null = null;
    let skipped: BindingRef | null = null;
    let parts = createList<Part<Child>>();
    if (is<Unpacking>(action)) {
        for (let i: uint32 = 0; i < action.count; i += 1) {
            const slot = frame.slot(new Id<Local>(action.first + i));
            const acquire = frame.builder.point(new AcquirePhase());
            appendRow(parts, new Part<Child>(i, null, frame.builder.binding(slot), false, acquire));
        }
    } else {
        const names = action.parts;
        let next = action.first;
        if (action.counted) {
            count = frame.builder.binding(frame.slot(new Id<Local>(next)));
            next += 1;
        }
        let at: uint32 = 0;
        for (let i: uint32 = 0; i < names.width; i += 1) {
            const exists = at < names.count && rows.positions.at(names.first + at) === i;
            const binding = exists ? frame.builder.binding(frame.slot(new Id<Local>(next))) : null;
            const acquire = frame.builder.point(new AcquirePhase());
            appendRow(parts, new Part<Child>(i, null, binding, false, acquire));
            if (exists) {
                at += 1;
                next += 1;
            }
        }
        if (names.skips) {
            skipped = frame.builder.binding(frame.slot(new Id<Local>(next)));
            next += 1;
        }
        if (names.rest) {
            const slot = frame.slot(new Id<Local>(next));
            const acquire = frame.builder.point(new AcquirePhase());
            appendRow(parts, new Part<Child>(null, null, frame.builder.binding(slot), true, acquire));
        }
    }
    if (source !== null) {
        if (is<Unpacking>(action)) {
            const operation = record(frame, action, source);
            frame.emitAt(origin, operation, take);
        } else {
            const operation = list(frame, rows, action, source);
            frame.emitAt(origin, operation, take);
        }
    }
    const complete = frame.builder.point(new Complete());
    frame.endExpression(origin);
    frame.occurrences.endStatement(frame.builder, new Destructure<Child>(input, move(parts), complete, count, skipped));
}

export function expect(frame: mut<Frame>, node: NodeId, action: Expecting): void {
    const position = unsigned(frame, action.position);
    const index = operand(frame, position);
    const limit = action.limit;
    const origin = patternOrigin(node, action.source);
    const type = frame.targets.primitive(kindUInt32);
    frame.occurrences.expression(frame.builder, origin, type);
    let size: Taken;
    if (is<Id<Local>>(limit)) {
        const slot = frame.slot(limit);
        const read = new Read(frame.builder.binding(slot));
        frame.occurrences.endExpression(frame.builder, read, ownedPassing, null);
        size = slot;
    } else {
        const extent = extentOf(frame, limit);
        frame.occurrences.endExpression(frame.builder, new Literal(extent), ownedPassing, null);
        size = extent;
    }
    const count = operand(frame, size);
    const check = frame.builder.point(new CheckPhase());
    const child = frame.occurrences.child(check);
    frame.emitAt(origin, new Bound(index, count, below, true, false), check);
    frame.occurrences.endStatement(frame.builder, new PatternCheck<Child>(child, action.position, check));
}
