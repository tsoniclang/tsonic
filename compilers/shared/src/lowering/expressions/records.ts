import {
    Construct,
    type ConstructionPart,
    Field,
    FieldGroup,
    Initializer,
    Projection,
    Read,
} from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import { type BindingRef, type Point, SelectPlace } from "../../core/bodies/structure.js";
import {
    Acquire as AcquirePhase,
    Complete as CompletePhase,
    Enter as EnterPhase,
} from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Begin, Complete } from "../../core/operations/build.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { Unpack } from "../../core/operations/parts.js";
import { FieldStep, Place, type Taken } from "../../core/storage/place.js";
import type { BodyPool, Run } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Write } from "../../core/operations/transfer.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId, RecordSource, RecordValue, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { extended, through } from "../places/places.js";
import { copied } from "../places/transfers.js";
import { widen } from "../places/unions.js";

// A field of the new record, and the node of its value.
class Filled implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly place: uint32;
    readonly type: TypeId;

    constructor(node: NodeId, place: uint32, type: TypeId) {
        this.node = node;
        this.place = place;
        this.type = type;
    }
}

function fill(
    frame: mut<Frame>,
    result: SlotId,
    field: Filled,
    value: Taken | null,
    install: Point,
): Initializer<Child> {
    const child = frame.occurrences.child(install);
    if (value !== null) {
        const step = frame.builder.rows.steps.add(new FieldStep(field.place, field.type));
        const path = frame.builder.rows.pool.single(step);
        const place = frame.builder.rows.places.add(new Place(result, path, field.type));
        frame.emitAt(new Origin(field.node, roleWritten), new Write(place, value, null), install);
    }
    return new Initializer<Child>(field.place, child, install);
}

export class Spread implements ImplicitlyCopyable {
    readonly binding: BindingRef;
    readonly acquire: Point;
    readonly parts: Run<Slot, BodyPool> | null;

    constructor(binding: BindingRef, acquire: Point, parts: Run<Slot, BodyPool> | null) {
        this.binding = binding;
        this.acquire = acquire;
        this.parts = parts;
    }
}

// Leaves the source and after it each field that the literal takes, copied from a loan or taken out of a new value.
export function takeFields(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    source: RecordSource,
    values: mut<List<Taken | null>>,
): Spread {
    const held = popRow(values);
    const origin = new Origin(row.node, roleWritten);
    const acquire = frame.builder.point(new AcquirePhase());
    if (held !== null && !is<Id<Slot>>(held)) {
        throw new Error("A record spread needs a slot");
    }
    let slots = new IdList<Slot>();
    let parts: Run<Slot, BodyPool> | null = null;
    if (held !== null && !source.lent) {
        for (let at: uint32 = 0; at < source.count; at += 1) {
            slots.append(frame.temporary(rows.sourceField(source, at).type));
        }
        parts = frame.builder.rows.pool.run(slots);
        frame.emitAt(origin, new Unpack(held, parts), acquire);
    }
    // Reserve the binding even on a path which cannot arrive at the spread.
    const receiver = held === null ? frame.temporary(row.type) : held;
    const binding = frame.builder.binding(receiver);
    appendRow<Taken | null>(values, held === null ? null : receiver);
    for (let at: uint32 = 0; at < source.count; at += 1) {
        const field = rows.sourceField(source, at);
        if (field.place === null) {
            continue;
        }
        frame.occurrences.expression(frame.builder, origin, field.to);
        frame.occurrences.expression(frame.builder, origin, row.type);
        frame.occurrences.endExpression(frame.builder, new Read(binding, null), readPassing, null);
        const base = frame.occurrences.child(frame.builder.point(new SelectPlace()));
        let value: Taken | null = null;
        if (held !== null && source.lent) {
            const whole = through(frame, held);
            const step = frame.builder.rows.steps.add(new FieldStep(at, field.type));
            const place = extended(frame, whole, step, field.type);
            value = copied(frame, row.node, place).slot;
        } else if (held !== null) {
            value = slots.at(at);
        }
        const wide = widen(frame, row, field.type, field.to, value);
        const projection = new Projection<Child>(base, new Field(at), frame.builder.acquisition(null));
        frame.occurrences.endExpression(frame.builder, move(projection), ownedPassing, null);
        appendRow<Taken | null>(values, wide);
    }
    return new Spread(binding, acquire, parts);
}

// The last values are those of the fields, in the order of the source. Nothing between the first and the last operation can
// fail or wait. Past a value that never arrives there is no record.
export function buildRecord(
    frame: mut<Frame>,
    rows: TypedRows,
    id: ExpressionId,
    spreads: mut<List<Spread>>,
    values: mut<List<Taken | null>>,
): Construct<Child> {
    const row = rows.expressions.at(id);
    const literal = row.meaning;
    if (!is<RecordValue>(literal)) {
        throw new Error("Expected a record literal");
    }
    let first = rowCount(values) - literal.count;
    let start = rowCount(spreads);
    for (let position: uint32 = 0; position < literal.count; position += 1) {
        const source = rows.expressions.at(rows.part(literal, position).value).meaning;
        if (is<RecordSource>(source)) {
            start -= 1;
            for (let at: uint32 = 0; at < source.count; at += 1) {
                if (rows.sourceField(source, at).place !== null) {
                    first -= 1;
                }
            }
        }
    }
    let reached = true;
    for (let position = first; position < rowCount(values); position += 1) {
        if (rowAt(values, position) === null) {
            reached = false;
        }
    }
    const result = frame.temporary(row.type);
    const origin = new Origin(row.node, roleWritten);
    if (reached) {
        frame.emit(origin, new Begin(result, row.type), new EnterPhase());
    }
    // No field has changed hands while another initializer can still fail.
    // Each proof write has its own ordinal at this one assembly.
    const complete = frame.builder.point(new CompletePhase());
    let parts = createList<ConstructionPart<Child>>();
    let next = first;
    let group = start;
    for (let position: uint32 = 0; position < literal.count; position += 1) {
        const part = rows.part(literal, position);
        const input = rows.expressions.at(part.value);
        const source = input.meaning;
        const place = part.place;
        if (is<RecordSource>(source)) {
            const acquisition = rowAt(spreads, group);
            group += 1;
            const child = frame.occurrences.child(acquisition.acquire);
            next += 1;
            let fields = createList<Initializer<Child>>();
            for (let at: uint32 = 0; at < source.count; at += 1) {
                const field = rows.sourceField(source, at);
                const to = field.place;
                if (to !== null) {
                    const install = new Filled(input.node, to, field.to);
                    const value: Taken | null = reached ? rowAt(values, next) : null;
                    appendRow(fields, fill(frame, result, install, value, complete));
                    next += 1;
                }
            }
            let unpacked = createList<BindingRef>();
            const outputs = acquisition.parts;
            if (outputs !== null) {
                for (let i: uint32 = 0; i < outputs.count; i += 1) {
                    const slot = frame.builder.rows.pool.at(outputs, i);
                    appendRow(unpacked, frame.builder.binding(slot));
                }
            }
            appendRow<ConstructionPart<Child>>(
                parts,
                new FieldGroup<Child>(child, acquisition.binding, move(fields), move(unpacked)),
            );
        } else if (place !== null) {
            const install = new Filled(input.node, place, part.type);
            const value: Taken | null = reached ? rowAt(values, next) : null;
            appendRow<ConstructionPart<Child>>(parts, fill(frame, result, install, value, complete));
            next += 1;
        }
    }
    while (rowCount(values) > first) {
        popRow(values);
    }
    while (rowCount(spreads) > start) {
        popRow(spreads);
    }
    appendRow<Taken | null>(values, reached ? result : null);
    if (reached) {
        frame.emitAt(origin, new Complete(result), complete);
    }
    return new Construct<Child>(frame.builder.binding(result), move(parts), complete);
}
