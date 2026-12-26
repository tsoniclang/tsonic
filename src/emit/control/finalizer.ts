import { wayLeft } from "@core/bodies/edge";
import type { Verified } from "@core/bodies/verified";
import { Leave, ThrowExit } from "@core/operations/control";
import type { OperationId, Operation } from "@core/operations/operation";
import { Goto, Label, giveResult, Return, End, Passage, Resume, When } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import { jump } from "./jump.js";

// A leave passes only through the finalizers recorded for its edge.
export class Finalizers {
    private guards: OperationId[];
    constructor() { this.guards = []; }

    open(this: mut<Finalizers>, id: OperationId): void { this.guards.add(id); }
    close(this: mut<Finalizers>): void { this.guards.pop(); }

    leave(code: Verified, id: OperationId, row: Leave, routine: mut<Routine>): void {
        let depth = this.guards.count;
        while (depth !== 0) {
            depth -= 1;
            const guard = this.guards[depth];
            const run = code.facts.operations.at(guard).continuations;
            for (let i: uint32 = 0; i < run.count; i += 1) {
                const edge = code.facts.continuations.at(code.facts.pool.at(run, i)).edge;
                if (edge.way.same(wayLeft) && edge.operation.same(id)) {
                    routine.statements.add(new Passage(guard.position, id.position));
                    return;
                }
            }
        }
        const result = jump(row.exit);
        if (result === null) throw new Error("A throw needs the error operand");
        if (is<Return>(result)) {
            const slot = result.slot;
            if (slot !== null && routine.slots[slot].type.storage()) {
                routine.returns.add(slot);
                routine.statements.add(new Goto(new Label(slot, giveResult)));
                return;
            }
        }
        routine.statements.add(result);
    }

    resume(code: Verified, guard: OperationId, routine: mut<Routine>): void {
        routine.statements.add(new Resume(guard.position));
        const run = code.facts.operations.at(guard).continuations;
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const edge = code.facts.continuations.at(code.facts.pool.at(run, i)).edge;
            if (!edge.way.same(wayLeft)) continue;
            const row: borrow<Operation> = code.body.rows.operations.at(edge.operation).operation;
            if (!is<Leave>(row) || is<ThrowExit>(row.exit)) continue;
            routine.statements.add(new When(new Passage(guard.position, edge.operation.position)));
            this.leave(code, edge.operation, row, routine);
            routine.statements.add(new End());
        }
    }
}
