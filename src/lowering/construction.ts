import { Begin, Complete } from "../core/build.js";
import { Leave, returnExit } from "../core/control.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { SlotId } from "../core/slot.js";
import { Error, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { TypedExpression } from "../typing/expressions.js";
import type { Frame } from "./frame.js";

export function building(frame: Frame): SlotId {
    if (!frame.output.constructing || frame.result === null) throw new Error("No object under construction");
    return frame.result;
}

export function begin(frame: mut<Frame>, node: NodeId): void {
    if (!frame.output.constructing) return;
    const start = new Begin(building(frame), frame.output.type);
    frame.emit(new Origin(node, roleWritten), start);
}

export function complete(frame: mut<Frame>, origin: Origin): void {
    if (frame.output.constructing) {
        const object = building(frame);
        frame.emit(origin, new Complete(object));
    }
    frame.emit(origin, new Leave(returnExit));
}

export function emptyObject(frame: mut<Frame>, row: TypedExpression): SlotId {
    const result = frame.temporary(row.type);
    const origin = new Origin(row.node, roleWritten);
    frame.emit(origin, new Begin(result, row.type));
    frame.emit(origin, new Complete(result));
    return result;
}
