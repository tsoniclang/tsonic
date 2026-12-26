import type { OperationId } from "@core/operations/operation";
import { SavedCase, SelectCase } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Frame } from "../frame/frame.js";

// A finalizer may have selected other release lists while a continuation waited.
export function restoreCases(frame: Frame, id: OperationId, handled: boolean, save: boolean, routine: mut<Routine>): void {
    const offset: uint32 = handled ? 2 : 1;
    const block = frame.plan.outline.inside(id) + offset;
    for (const scope of frame.open) {
        const restored = frame.numbers.restored(scope, id, block);
        if (restored === null) continue;
        const number = restored.number;
        if (number === null) routine.statements.add(new SavedCase(scope.position, id.position, save));
        else if (!save) routine.statements.add(new SelectCase(scope.position, number, false));
    }
}
