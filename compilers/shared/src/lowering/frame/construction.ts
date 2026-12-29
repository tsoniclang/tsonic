import {
    Complete as CompletePhase,
    Enter as EnterPhase,
    Observe as ObservePhase,
} from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { Begin, Complete, Quoted } from "../../core/operations/build.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Quotation } from "../../types/formation/quotations.js";
import type { QuotedRead, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "./frame.js";

export function building(frame: Frame): SlotId {
    const object = frame.object;
    if (object === null) {
        throw new Error("No object under construction");
    }
    return object;
}

export function begin(frame: mut<Frame>, node: NodeId): void {
    if (!frame.output.constructing) {
        return;
    }
    const start = new Begin(building(frame), frame.output.type);
    frame.emit(new Origin(node, roleWritten), start, new EnterPhase());
}

export function emptyObject(frame: mut<Frame>, row: TypedExpression): SlotId {
    const result = frame.temporary(row.type);
    const origin = new Origin(row.node, roleWritten);
    frame.emit(origin, new Begin(result, row.type), new EnterPhase());
    frame.emit(origin, new Complete(result), new CompletePhase());
    return result;
}

// In a template the quotation is the position of the `ast` parameter. The instance puts its own arrow there.
export function quotedInput(frame: mut<Frame>, row: TypedExpression, read: QuotedRead): SlotId {
    const result = frame.temporary(row.type);
    frame.emit(
        new Origin(row.node, roleWritten),
        new Quoted(result, row.type, new Id<Quotation>(read.position)),
        new ObservePhase(),
    );
    return result;
}
