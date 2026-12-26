import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Start, Yield, Background, type Advance, type Await } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { wayClosed } from "@core/bodies/edge";
import type { Routine } from "../../tree/routine.js";
import { whole } from "../slots/operand.js";
import { Reference } from "../../tree/expression.js";
import { Cleanup, Catch, Guard, Finalize, Park, EndPark, IfEnded, RequestItem, Background as Detach, End, OnClose, EndCondition, Try, Wait } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { edge } from "../releases/handler.js";

export function suspend(frame: Frame, id: OperationId, operation: Await | Background | Start | Yield, routine: mut<Routine>): boolean {
    if (is<Background>(operation)) {
        routine.statements.add(new Detach(operation.value.position));
        return true;
    }
    if (is<Start>(operation) || is<Yield>(operation)) {
        if (is<Start>(operation)) routine.statements.add(new Park(null));
        else {
            let item = whole(frame.plan.program, operation.value);
            if (item === null) return false;
            if (is<Reference>(item) && routine.slots[item.slot].type.storage()) item.take = true;
            routine.statements.add(new Park(move(item)));
        }
        edge(frame, id, wayClosed, routine);
        routine.statements.add(new EndPark(is<Start>(operation)));
        return true;
    }
    const input = operation.task;
    if (!is<Id<Slot>>(input) || routine.outcome === null) return false;
    const target = operation.result;
    routine.statements.add(new Wait(input.position, target === null ? null : target.position,
        target !== null && routine.slots[target.position].type.storage()));
    routine.statements.add(new OnClose());
    edge(frame, id, wayClosed, routine);
    routine.statements.add(new EndCondition(true));
    routine.statements.add(new End());
    return true;
}

export function request(frame: Frame, id: OperationId, op: Advance, routine: mut<Routine>, guarded: boolean): void {
    const cursor = op.sequence.position;
    routine.statements.add(new RequestItem(cursor, op.result.position, routine.slots[cursor].type.item, op.waits));
    if (op.waits) {
        routine.statements.add(new OnClose());
        edge(frame, id, wayClosed, routine);
        routine.statements.add(new EndCondition(true));
        routine.statements.add(new End());
    }
    routine.statements.add(new IfEnded(op.result.position, guarded ? id.position : null, op.waits));
}

// Try/Cleanup pairs are nested independently of the source guards.
// A yield in a try with finally alone remains a native yield.
export function nativeIterator(row: Routine): boolean {
    let starts: uint32[] = [];
    let guards: uint32[] = [];
    let caught: uint32 = 0;
    let yielded: uint32 = 0;
    for (const item of row.statements) {
        if (is<Catch>(item)) caught += 1;
        if (is<End>(item) && item.handler) caught -= 1;
        if (is<Park>(item) && item.item !== null) {
            if (caught !== 0) return false;
            yielded += 1;
        }
        if (is<Try>(item)) starts.add(yielded);
        if (is<Guard>(item)) guards.add(yielded);
        if (is<Finalize>(item)) {
            const before = guards.pop();
            if (before === null || before !== yielded) return false;
        }
        if (is<Catch>(item) || is<Cleanup>(item)) {
            const before = starts.pop();
            if (before === null || (is<Catch>(item) && before !== yielded)) return false;
        }
    }
    return true;
}
