import {
    Acquire as AcquirePhase,
    Complete as CompletePhase,
    Enter as EnterPhase,
    Install as InstallPhase,
} from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Begin, Complete } from "../../core/operations/build.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { Unpack } from "../../core/operations/parts.js";
import { FieldStep, Place, type Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Write } from "../../core/operations/transfer.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { RecordSource, type RecordValue, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { extended, through } from "../places/places.js";
import { read } from "../places/transfers.js";
import { widen } from "../places/unions.js";

// The number of values that the parts of the literal leave.
function width(rows: TypedRows, literal: RecordValue): uint32 {
    let count = literal.count;
    for (let position: uint32 = 0; position < literal.count; position += 1) {
        const source = rows.expressions.at(rows.part(literal, position).value).meaning;
        if (!is<RecordSource>(source)) {
            continue;
        }
        for (let at: uint32 = 0; at < source.count; at += 1) {
            if (rows.sourceField(source, at).place !== null) {
                count += 1;
            }
        }
    }
    return count;
}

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

function fill(frame: mut<Frame>, result: SlotId, field: Filled, value: Taken | null): void {
    if (value === null) {
        return;
    }
    const step = frame.builder.rows.steps.add(new FieldStep(field.place, field.type));
    const path = frame.builder.rows.pool.single(step);
    const place = frame.builder.rows.places.add(new Place(result, path, field.type));
    frame.emit(new Origin(field.node, roleWritten), new Write(place, value, null), new InstallPhase());
}

// Leaves the source and after it each field that the literal takes, copied from a loan or taken out of a new value.
export function takeFields(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    source: RecordSource,
    values: mut<List<Taken | null>>,
): void {
    const held = popRow(values);
    if (held !== null && !is<Id<Slot>>(held)) {
        throw new Error("A record spread needs a slot");
    }
    let slots = new IdList<Slot>();
    if (held !== null && !source.lent) {
        for (let at: uint32 = 0; at < source.count; at += 1) {
            slots.append(frame.temporary(rows.sourceField(source, at).type));
        }
        const parts = frame.builder.rows.pool.run(slots);
        frame.emit(new Origin(row.node, roleWritten), new Unpack(held, parts), new AcquirePhase());
    }
    appendRow<Taken | null>(values, held);
    for (let at: uint32 = 0; at < source.count; at += 1) {
        const field = rows.sourceField(source, at);
        if (field.place === null) {
            continue;
        }
        let value: Taken | null = null;
        if (held !== null && source.lent) {
            const whole = through(frame, held);
            const step = frame.builder.rows.steps.add(new FieldStep(at, field.type));
            const place = extended(frame, whole, step, field.type);
            value = read(frame, row.node, place, ownedPassing);
        } else if (held !== null) {
            value = slots.at(at);
        }
        const wide = widen(frame, row, field.type, field.to, value);
        appendRow<Taken | null>(values, wide);
    }
}

// The last values are those of the fields, in the order of the source. Nothing between the first and the last operation can
// fail or wait. Past a value that never arrives there is no record.
export function buildRecord(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    literal: RecordValue,
    values: mut<List<Taken | null>>,
): SlotId | null {
    const first = rowCount(values) - width(rows, literal);
    let complete = true;
    for (let position = first; position < rowCount(values); position += 1) {
        const value: Taken | null = rowAt(values, position);
        if (value === null) {
            complete = false;
        }
    }
    if (!complete) {
        while (rowCount(values) > first) {
            popRow(values);
        }
        return null;
    }
    const result = frame.temporary(row.type);
    const origin = new Origin(row.node, roleWritten);
    frame.emit(origin, new Begin(result, row.type), new EnterPhase());
    let next = first;
    for (let position: uint32 = 0; position < literal.count; position += 1) {
        const part = rows.part(literal, position);
        const row = rows.expressions.at(part.value);
        const source = row.meaning;
        const place = part.place;
        if (is<RecordSource>(source)) {
            // The value itself lies below its fields.
            next += 1;
            for (let at: uint32 = 0; at < source.count; at += 1) {
                const field = rows.sourceField(source, at);
                const to = field.place;
                if (to === null) {
                    continue;
                }
                fill(frame, result, new Filled(row.node, to, field.to), rowAt(values, next));
                next += 1;
            }
        } else if (place !== null) {
            fill(frame, result, new Filled(row.node, place, part.type), rowAt(values, next));
            next += 1;
        }
    }
    while (rowCount(values) > first) {
        popRow(values);
    }
    frame.emit(origin, new Complete(result), new CompletePhase());
    return result;
}
