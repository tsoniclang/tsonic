import { Id } from "../base/id.js";
import { Begin, Complete, Quoted } from "../core/build.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { SlotId } from "../core/slot.js";
import { Error, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { Quotation } from "../types/quotations.js";
import type { QuotedRead, TypedExpression } from "../typing/expressions.js";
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
