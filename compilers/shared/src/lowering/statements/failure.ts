import type { Child } from "../../core/bodies/links.js";
import { ThrowValue } from "../../core/bodies/statements.js";
import { Leave as LeavePhase } from "../../core/bodies/structure.js";
import { Leave, ThrowExit } from "../../core/operations/control.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { Handler, Throw } from "../../typing/rows/statements.js";
import { kindNever } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { expression } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";

export function thrown(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Throw): void {
    const origin = new Origin(node, roleWritten);
    frame.beginExpression();
    const value = expression(frame, rows, action.value);
    if (frame.stopped()) {
        return;
    }
    if (value === null) {
        frame.endExpression(origin);
        frame.occurrences.interrupted(frame.builder, origin, frame.targets.primitive(kindNever));
        return;
    }
    const leave = frame.builder.point(new LeavePhase());
    const error = frame.occurrences.child(leave);
    frame.emitAt(origin, new Leave(new ThrowExit(value)), leave);
    frame.endExpression(origin);
    frame.occurrences.endStatement(frame.builder, new ThrowValue<Child>(error, leave));
}

// The scope of the handler owns the error, also if it has no name.
export function caught(frame: mut<Frame>, rows: TypedRows, handler: Handler, type: TypeId): SlotId {
    const local = handler.error;
    if (local === null) {
        return frame.temporary(type);
    }
    frame.declare(local, rows.locals.at(local));
    return frame.slot(local);
}
