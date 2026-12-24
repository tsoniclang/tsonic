import { Await, Start, Yield } from "../core/control.js";
import { Origin, roleImplicitCopy, roleSuspension, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import { Copy } from "../core/transfer.js";
import type { mut, uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { ownedPassing } from "../types/type-rows.js";
import type { TypedRows } from "../typing/body.js";
import type { TypedExpression } from "../typing/expressions.js";
import type { Locals } from "../typing/locals.js";
import type { Yielding } from "../typing/statements.js";
import { type Frame, slotName } from "./frame.js";
import { through } from "./places.js";
import { widen } from "./unions.js";
import { resultOfExpression } from "./values.js";

// A generator owns its inputs and waits until somebody asks for the first value.
export function start(frame: mut<Frame>, generator: NodeId | null): void {
    if (generator !== null) frame.emit(new Origin(generator, roleSuspension), new Start());
}

// An async function that waits cannot use what the caller has lent. Its copies are there until it ends.
export function own(frame: mut<Frame>, locals: Locals): void {
    const kept = locals.kept();
    for (let position: uint32 = 0; position < kept.count(); position += 1) {
        const id = kept.at(position);
        const input = locals.at(id);
        const name = slotName(input, roleWritten);
        const scope = frame.scope();
        const slot = frame.builder.local(input.type, ownedPassing, name, scope, false);
        const lent = frame.slot(id);
        const place = through(frame, lent);
        frame.emit(new Origin(input.site, roleImplicitCopy), new Copy(slot, place, false));
        frame.replace(id, slot);
    }
}

export function wait(frame: mut<Frame>, row: TypedExpression, task: Taken | null): SlotId | null {
    if (task === null) return null;
    const result = resultOfExpression(frame, row.type);
    frame.emit(new Origin(row.node, roleWritten), new Await(result, task));
    return result;
}

export function give(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Yielding, given: Taken | null): void {
    const source = rows.expressions.at(action.value);
    const value = widen(frame, source, source.type, action.element, given);
    if (value !== null) frame.emit(new Origin(node, roleWritten), new Yield(value));
}
