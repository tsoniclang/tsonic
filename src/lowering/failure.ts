import { Leave, ThrowExit } from "../core/control.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { SlotId } from "../core/slot.js";
import type { mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { TypedRows } from "../typing/body.js";
import type { Handler, Throw } from "../typing/statements.js";
import type { TypeId } from "../types/type-rows.js";
import { expression } from "./expressions.js";
import type { Frame } from "./frame.js";

export function thrown(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Throw): void {
    const origin = new Origin(node, roleWritten);
    frame.beginExpression();
    const value = expression(frame, rows, action.value);
    if (frame.stopped()) return;
    if (value !== null) frame.emit(origin, new Leave(new ThrowExit(value)));
    frame.endExpression(origin);
}

// The scope of the handler owns the error, also if it has no name.
export function caught(frame: mut<Frame>, rows: TypedRows, handler: Handler, type: TypeId): SlotId {
    const local = handler.error;
    if (local === null) return frame.temporary(type);
    frame.declare(local, rows.locals.at(local));
    return frame.slot(local);
}
