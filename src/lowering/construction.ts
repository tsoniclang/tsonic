import { Id } from "../base/id.js";
import { Begin, Complete, Quoted } from "../core/build.js";
import { Origin, roleWritten } from "../core/origin.js";
import { FieldStep, Place, type Taken } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import { Write } from "../core/transfer.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { NodeId } from "../syntax/node.js";
import type { Quotation } from "../types/quotations.js";
import type { TypedRows } from "../typing/body.js";
import type { QuotedRead, RecordValue, TypedExpression } from "../typing/expressions.js";
import type { Frame } from "./frame.js";

export function building(frame: Frame): SlotId {
    const object = frame.object;
    if (object === null) throw new Error("No object under construction");
    return object;
}

export function begin(frame: mut<Frame>, node: NodeId): void {
    if (!frame.output.constructing) return;
    const start = new Begin(building(frame), frame.output.type);
    frame.emit(new Origin(node, roleWritten), start);
}

export function emptyObject(frame: mut<Frame>, row: TypedExpression): SlotId {
    const result = frame.temporary(row.type);
    const origin = new Origin(row.node, roleWritten);
    frame.emit(origin, new Begin(result, row.type));
    frame.emit(origin, new Complete(result));
    return result;
}

// In a template the quotation is the position of the `ast` parameter. The instance puts its own arrow there.
export function quotedInput(frame: mut<Frame>, row: TypedExpression, read: QuotedRead): SlotId {
    const result = frame.temporary(row.type);
    frame.emit(new Origin(row.node, roleWritten), new Quoted(result, row.type, new Id<Quotation>(read.position)));
    return result;
}

// The last values are those of the fields, in the order of the source. Nothing between the first and the last operation can
// fail or wait. Past a value that never arrives there is no record.
export function buildRecord(frame: mut<Frame>, rows: TypedRows, row: TypedExpression, literal: RecordValue,
    values: mut<List<Taken | null>>): SlotId | null {
    const first = rowCount(values) - literal.count;
    let complete = true;
    for (let position: uint32 = 0; position < literal.count; position += 1) {
        const value: Taken | null = rowAt(values, first + position);
        if (value === null) complete = false;
    }
    if (!complete) {
        while (rowCount(values) > first) popRow(values);
        return null;
    }
    const result = frame.temporary(row.type);
    const origin = new Origin(row.node, roleWritten);
    frame.emit(origin, new Begin(result, row.type));
    for (let position: uint32 = 0; position < literal.count; position += 1) {
        const part = rows.part(literal, position);
        const value: Taken | null = rowAt(values, first + position);
        if (value === null) continue;
        const step = frame.builder.rows.steps.add(new FieldStep(part.place, part.type));
        const path = frame.builder.rows.pool.single(step);
        const place = frame.builder.rows.places.add(new Place(result, path, part.type));
        frame.emit(new Origin(rows.expressions.at(part.value).node, roleWritten), new Write(place, value, null));
    }
    while (rowCount(values) > first) popRow(values);
    frame.emit(origin, new Complete(result));
    return result;
}
