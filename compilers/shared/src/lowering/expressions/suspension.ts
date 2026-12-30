import { LocalDeclaration } from "../../core/bodies/builder.js";
import { Offer } from "../../core/bodies/statements.js";
import type { Child, Pause } from "../../core/bodies/links.js";
import { pause } from "../frame/occurrences.js";
import { Acquire, Observe as ObservePhase, Request as RequestPhase } from "../../core/bodies/structure.js";
import { Await, Start, Yield } from "../../core/operations/control.js";
import { Origin, roleImplicitCopy, roleSuspension, roleWritten } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Copy } from "../../core/operations/transfer.js";
import { Error, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Locals } from "../../typing/rows/locals.js";
import type { Yielding } from "../../typing/rows/statements.js";
import { type Frame, slotName } from "../frame/frame.js";
import { through } from "../places/places.js";
import { widenInput } from "../places/unions.js";
import { resultOfExpression } from "../values/values.js";

// A generator owns its inputs and waits until somebody asks for the first value.
export function start(frame: mut<Frame>, generator: NodeId | null): void {
    if (generator !== null) {
        frame.emit(new Origin(generator, roleSuspension), new Start(), new RequestPhase());
    }
}

// An async function that waits cannot use what the caller has lent. Its copies are there until it ends.
export function own(frame: mut<Frame>, locals: Locals): void {
    const kept = locals.kept();
    for (let position: uint32 = 0; position < kept.count(); position += 1) {
        const id = kept.at(position);
        const input = locals.at(id);
        const name = slotName(input, roleWritten);
        const scope = frame.scope();
        const slot = frame.builder.local(
            input.type,
            ownedPassing,
            new LocalDeclaration(name, scope, false, frame.occurrences.enclosing()),
        );
        const lent = frame.slot(id);
        const place = through(frame, lent);
        frame.emit(new Origin(input.site, roleImplicitCopy), new Copy(slot, place), new ObservePhase());
        frame.replace(id, slot);
    }
}

export function wait(frame: mut<Frame>, row: TypedExpression, task: Taken | null, waiting: Pause): SlotId | null {
    if (task === null) {
        return null;
    }
    const result = resultOfExpression(frame, row.type, ownedPassing);
    frame.emitAt(new Origin(row.node, roleWritten), new Await(result, task), waiting.suspend);
    return result;
}

export function give(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Yielding,
    given: Taken,
): Offer<Child, Pause> {
    const source = rows.expressions.at(action.value);
    const value = widenInput(frame, source, source.type, action.element, given);
    if (value === null) {
        throw new Error("Lost the value of a converted offer");
    }
    return offer(frame, new Origin(node, roleWritten), new Origin(source.node, roleWritten), value);
}

// The suspended item outlives its operand. Keep the resumption inside the
// offer, even when it is the last statement of a protected sequence.
export function beginOffer(frame: mut<Frame>): void {
    frame.beginExpression();
    frame.beginExpression();
}

export function offer(frame: mut<Frame>, origin: Origin, operand: Origin, value: Taken): Offer<Child, Pause> {
    const transfer = frame.builder.point(new Acquire());
    const child = frame.occurrences.child(transfer);
    const held = frame.endOperand(operand, transfer, value);
    if (held === null) {
        throw new Error("Missing acquired offer");
    }
    const waiting = pause(frame.builder);
    frame.emitAt(origin, new Yield(held), waiting.suspend);
    frame.endExpression(origin);
    return new Offer<Child, Pause>(child, transfer, waiting);
}
