import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Background, type Await } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { wayClosed } from "@core/bodies/edge";
import type { Routine } from "../../tree/routine.js";
import { Background as Detach, End, OnClose, Rethrow, Try, Wait } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { edge } from "../releases/handler.js";

export function suspend(frame: Frame, id: OperationId, operation: Await | Background, routine: mut<Routine>): boolean {
    if (is<Background>(operation)) {
        routine.statements.add(new Detach(operation.value.position));
        return true;
    }
    const input = operation.task;
    if (!is<Id<Slot>>(input) || routine.outcome === null) return false;
    const target = operation.result;
    routine.statements.add(new Try(null));
    routine.statements.add(new Wait(input.position, target === null ? null : target.position,
        target !== null && routine.slots[target.position].type.storage()));
    routine.statements.add(new OnClose());
    edge(frame, id, wayClosed, routine);
    routine.statements.add(new Rethrow());
    routine.statements.add(new End());
    return true;
}
